import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  RecentScan,
  ScanProgress,
  SystemInfo,
  Theme,
  ToastItem,
  ToastKind,
} from './types';
import { ScanModel } from './lib/model';
import { formatCount } from './lib/format';
import HomeView from './components/HomeView';
import ScanningView from './components/ScanningView';
import ResultsView from './components/ResultsView';
import Toasts from './components/Toasts';
import Logo from './components/Logo';
import { ThemeToggle } from './components/TitleBar';

type Phase = 'home' | 'scanning' | 'results';

const THEME_KEY = 'sizetree.theme';
const RECENT_KEY = 'sizetree.recent.v1';

function loadTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    // localStorage unavailable — fall through to default.
  }
  return 'dark';
}

function loadRecent(): RecentScan[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is RecentScan => (
        Boolean(item)
        && typeof item.path === 'string'
        && typeof item.name === 'string'
        && typeof item.size === 'number'
        && typeof item.files === 'number'
        && typeof item.at === 'number'
      ))
      .slice(0, 5);
  } catch {
    return [];
  }
}

function MissingShell({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  return (
    <div className="screen missing-screen">
      <header className="titlebar">
        <div className="titlebar-brand">
          <Logo size={26} />
          <span className="brand-name">SizeTree</span>
        </div>
        <div className="titlebar-center" />
        <div className="titlebar-actions">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>
      <div className="missing-body">
        <div className="missing-card">
          <Logo size={52} />
          <h1>SizeTree needs its desktop shell</h1>
          <p>
            This interface talks to your file system through Electron. Start the app with{' '}
            <code>npm run dev</code> or launch the built version with <code>npm start</code>.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [apiMissing, setApiMissing] = useState(false);
  const [phase, setPhase] = useState<Phase>('home');
  const [model, setModel] = useState<ScanModel | null>(null);
  const [revision, setRevision] = useState(0);
  const [scanNonce, setScanNonce] = useState(0);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [scanTarget, setScanTarget] = useState('');
  const [recent, setRecent] = useState<RecentScan[]>(loadRecent);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const modelRef = useRef<ScanModel | null>(null);
  const phaseRef = useRef<Phase>('home');
  const toastIdRef = useRef(0);
  const toastTimersRef = useRef<number[]>([]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage failures.
    }
    window.sizeTree?.setTitleBarTheme({
      color: theme === 'dark' ? '#0a0f1c' : '#f4f6fb',
      symbolColor: theme === 'dark' ? '#cbd5e1' : '#334155',
    });
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    } catch {
      // Ignore storage failures.
    }
  }, [recent]);

  useEffect(() => () => {
    toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = toastIdRef.current + 1;
    toastIdRef.current = id;
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
      toastTimersRef.current = toastTimersRef.current.filter((entry) => entry !== timer);
    }, kind === 'error' ? 6500 : 4600);
    toastTimersRef.current.push(timer);
  }, []);

  useEffect(() => {
    const api = window.sizeTree;
    if (!api) {
      setApiMissing(true);
      return undefined;
    }
    let alive = true;

    api.getSystemInfo()
      .then((info) => {
        if (alive) setSystemInfo(info);
      })
      .catch(() => {
        // Home view still works with a manual path.
      });

    const offs = [
      api.onScanProgress((nextProgress) => {
        setProgress(nextProgress);
      }),
      api.onScanComplete((payload) => {
        const nextModel = new ScanModel(payload);
        modelRef.current = nextModel;
        setModel(nextModel);
        setRevision((value) => value + 1);
        setScanNonce((value) => value + 1);
        setProgress(null);
        setPhase('results');
        setRecent((prev) => {
          const entry: RecentScan = {
            path: payload.rootPath,
            name: payload.rootName,
            size: nextModel.totalSize,
            files: nextModel.totalFiles,
            at: Date.now(),
          };
          return [entry, ...prev.filter((item) => item.path.toLowerCase() !== entry.path.toLowerCase())].slice(0, 5);
        });
        if (payload.errorCount > 0) {
          addToast(
            `Scan finished · ${formatCount(payload.errorCount)} inaccessible item${payload.errorCount === 1 ? '' : 's'} skipped`,
            'warning',
          );
        }
      }),
      api.onScanError(({ message }) => {
        setProgress(null);
        setPhase(modelRef.current ? 'results' : 'home');
        addToast(message || 'The scan failed.', 'error');
      }),
      api.onScanCancelled(() => {
        setProgress(null);
        setPhase(modelRef.current ? 'results' : 'home');
        addToast('Scan cancelled.', 'info');
      }),
      api.onNewScan(() => {
        if (phaseRef.current !== 'scanning') setPhase('home');
      }),
    ];

    return () => {
      alive = false;
      offs.forEach((off) => off());
    };
  }, [addToast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const startScan = useCallback(async (rawPath: string) => {
    const api = window.sizeTree;
    if (!api) return;
    const target = rawPath.trim();
    if (!target) {
      addToast('Enter a folder or drive path first.', 'info');
      return;
    }
    setScanTarget(target);
    setProgress(null);
    setPhase('scanning');
    const result = await api.startScan(target);
    if (!result.ok) {
      setProgress(null);
      setPhase(modelRef.current ? 'results' : 'home');
      addToast(result.error || 'Could not start the scan.', 'error');
    }
  }, [addToast]);

  const cancelScan = useCallback(() => {
    window.sizeTree?.cancelScan();
  }, []);

  const goHome = useCallback(() => {
    if (phaseRef.current !== 'scanning') setPhase('home');
  }, []);

  const backToResults = useCallback(() => {
    if (modelRef.current) setPhase('results');
  }, []);

  const handleModelChanged = useCallback(() => {
    setRevision((value) => value + 1);
  }, []);

  let content;
  if (apiMissing) {
    content = <MissingShell theme={theme} onToggleTheme={toggleTheme} />;
  } else if (phase === 'scanning') {
    content = (
      <ScanningView
        rootPath={scanTarget}
        progress={progress}
        theme={theme}
        onToggleTheme={toggleTheme}
        onCancel={cancelScan}
      />
    );
  } else if (phase === 'results' && model) {
    content = (
      <ResultsView
        key={scanNonce}
        model={model}
        revision={revision}
        theme={theme}
        onToggleTheme={toggleTheme}
        onGoHome={goHome}
        onModelChanged={handleModelChanged}
        addToast={addToast}
      />
    );
  } else {
    content = (
      <HomeView
        systemInfo={systemInfo}
        theme={theme}
        onToggleTheme={toggleTheme}
        onStartScan={startScan}
        recent={recent}
        hasResult={Boolean(model)}
        onBackToResults={backToResults}
      />
    );
  }

  return (
    <div className="app">
      {content}
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
