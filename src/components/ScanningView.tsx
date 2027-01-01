import { useEffect, useRef, useState } from 'react';
import { Clock, Files, FolderOpen, FolderSearch, FolderTree, Lightbulb, X } from 'lucide-react';
import type { ScanProgress, Theme } from '../types';
import { basenameOfPath, formatBytes, formatCount, formatDuration, tailTruncate } from '../lib/format';
import TitleBar, { ThemeToggle } from './TitleBar';

interface ScanningViewProps {
  rootPath: string;
  progress: ScanProgress | null;
  theme: Theme;
  onToggleTheme: () => void;
  onCancel: () => void;
}

const TIPS = [
  'Click any folder tile in the treemap to drill straight into it.',
  'The Contents tab sorts a folder by size, name, date, or type.',
  'Insights breaks storage down by file type and surfaces the largest files.',
  'Changed your mind? SizeTree moves items to the Recycle Bin, so you can restore them.',
  'Use the search bar (Ctrl + K) to find large files anywhere in the scan.',
];

function useEasedNumber(target: number, duration = 260): number {
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);

  useEffect(() => {
    const from = displayRef.current;
    if (from === target) return undefined;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const value = from + (target - from) * eased;
      displayRef.current = value;
      setDisplay(value);
      if (progress < 1) raf = requestAnimationFrame(tick);
      else displayRef.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return display;
}

export default function ScanningView({
  rootPath,
  progress,
  theme,
  onToggleTheme,
  onCancel,
}: ScanningViewProps) {
  const startRef = useRef<number>(Date.now());
  const [elapsed, setElapsed] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setElapsed(Date.now() - startRef.current), 100);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setTipIndex((i) => (i + 1) % TIPS.length), 4600);
    return () => window.clearInterval(timer);
  }, []);

  const files = progress?.files ?? 0;
  const folders = progress?.folders ?? 0;
  const bytes = progress?.bytes ?? 0;
  const easedBytes = useEasedNumber(bytes);
  const currentPath = progress?.currentPath ?? rootPath;
  const title = basenameOfPath(rootPath);
  const elapsedMs = Math.max(elapsed, progress?.elapsedMs ?? 0);

  return (
    <div className="screen scanning-screen">
      <TitleBar
        center={<span className="titlebar-tagline">Scanning</span>}
        actions={<ThemeToggle theme={theme} onToggle={onToggleTheme} />}
      />

      <div className="scanning-body">
        <div className="scan-backdrop" aria-hidden="true" />
        <div className="scan-content">
          <div className="scan-card">
            <div className="scan-orb" aria-hidden="true">
              <span className="scan-orb-ring" />
              <span className="scan-orb-ring scan-orb-ring-2" />
              <span className="scan-orb-core">
                <FolderSearch size={30} />
              </span>
            </div>

            <div className="scan-eyebrow">Scanning folder</div>
            <h2 className="scan-title">{title}</h2>
            <div className="scan-root-path selectable" title={rootPath}>{rootPath}</div>

            <div className="scan-size-label">Discovered so far</div>
            <div className="scan-size">{formatBytes(easedBytes)}</div>

            <div className="scan-stats">
              <div className="scan-stat">
                <span className="scan-stat-ico"><Files size={15} /></span>
                <span className="scan-stat-val">{formatCount(files)}</span>
                <span className="scan-stat-lab">Files</span>
              </div>
              <div className="scan-stat">
                <span className="scan-stat-ico"><FolderTree size={15} /></span>
                <span className="scan-stat-val">{formatCount(folders)}</span>
                <span className="scan-stat-lab">Folders</span>
              </div>
              <div className="scan-stat">
                <span className="scan-stat-ico"><Clock size={15} /></span>
                <span className="scan-stat-val">{formatDuration(elapsedMs)}</span>
                <span className="scan-stat-lab">Elapsed</span>
              </div>
            </div>

            <div className="scan-progress" role="progressbar" aria-label="Scanning in progress">
              <span className="scan-progress-glow" />
            </div>

            <div className="scan-current" title={currentPath}>
              <FolderOpen size={14} />
              <span>{tailTruncate(currentPath, 92)}</span>
            </div>

            <button type="button" className="btn btn-secondary scan-cancel" onClick={onCancel}>
              <X size={15} />
              Cancel scan
            </button>
          </div>

          <div className="scan-tip">
            <Lightbulb size={15} />
            <span key={tipIndex} className="scan-tip-text">{TIPS[tipIndex]}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
