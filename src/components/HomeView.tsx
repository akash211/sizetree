import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Download,
  FileText,
  Film,
  FolderOpen,
  HardDrive,
  History,
  Image as ImageIcon,
  Monitor,
  Music,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { RecentScan, SystemInfo, Theme } from '../types';
import { formatBytes, formatCount, formatPercent, formatRelativeTime } from '../lib/format';
import TitleBar, { ThemeToggle } from './TitleBar';

interface HomeViewProps {
  systemInfo: SystemInfo | null;
  theme: Theme;
  onToggleTheme: () => void;
  onStartScan: (path: string) => void;
  recent: RecentScan[];
  hasResult: boolean;
  onBackToResults: () => void;
}

const QUICK_ICONS: Record<string, LucideIcon> = {
  desktop: Monitor,
  downloads: Download,
  documents: FileText,
  pictures: ImageIcon,
  videos: Film,
  music: Music,
};

const QUICK_TONES: Record<string, string> = {
  desktop: 'indigo',
  downloads: 'sky',
  documents: 'teal',
  pictures: 'pink',
  videos: 'orange',
  music: 'violet',
};

function HeroPreview() {
  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="preview-window">
        <div className="preview-head">
          <div className="preview-dots">
            <span />
            <span />
            <span />
          </div>
          <span className="preview-title">Storage overview</span>
          <span className="preview-meta">953 GB</span>
        </div>
        <div className="preview-map">
          <div className="pm pm-movies"><span className="pm-name">Movies</span><span className="pm-size">142 GB</span></div>
          <div className="pm pm-projects"><span className="pm-name">Projects</span><span className="pm-size">86 GB</span></div>
          <div className="pm pm-downloads"><span className="pm-name">Downloads</span><span className="pm-size">41 GB</span></div>
          <div className="pm pm-photos"><span className="pm-name">Photos</span><span className="pm-size">28 GB</span></div>
          <div className="pm pm-music"><span className="pm-name">Music</span></div>
          <div className="pm pm-docs"><span className="pm-name">Docs</span></div>
          <div className="pm pm-cache"><span className="pm-name">Cache</span></div>
        </div>
      </div>
      <div className="preview-chip chip-top">
        <span className="chip-ico"><Sparkles size={13} /></span>
        <div>
          <strong>38.6 GB</strong>
          <span>ready to reclaim</span>
        </div>
      </div>
      <div className="preview-chip chip-bottom">
        <span className="chip-dot chip-dot-orange" />
        <div>
          <strong>Movies</strong>
          <span>biggest folder · 31%</span>
        </div>
      </div>
    </div>
  );
}

export default function HomeView({
  systemInfo,
  theme,
  onToggleTheme,
  onStartScan,
  recent,
  hasResult,
  onBackToResults,
}: HomeViewProps) {
  const [pathInput, setPathInput] = useState('');
  const [inputError, setInputError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = pathInput.trim();
    if (!trimmed) {
      setInputError(true);
      inputRef.current?.focus();
      return;
    }
    setInputError(false);
    onStartScan(trimmed);
  };

  const handleBrowse = async () => {
    const api = window.sizeTree;
    if (!api) return;
    const picked = await api.pickFolder(pathInput.trim() || systemInfo?.defaultPath);
    if (picked) {
      setPathInput(picked);
      setInputError(false);
      inputRef.current?.focus();
    }
  };

  const drives = systemInfo?.drives ?? [];
  const quickFolders = systemInfo?.quickFolders ?? [];
  const placeholder = systemInfo?.defaultPath ?? 'C:\\Users\\you';

  return (
    <div className="screen home-screen">
      <TitleBar
        center={<span className="titlebar-tagline">Visual disk space analyzer</span>}
        actions={<ThemeToggle theme={theme} onToggle={onToggleTheme} />}
      />

      <div className="home-scroll">
        <div className="home-backdrop" aria-hidden="true" />
        <main className="home-container">
          <section className="hero">
            <div className="hero-copy">
              <div className="hero-topline">
                <span className="eyebrow-pill">
                  <Sparkles size={13} />
                  Visual disk analyzer
                </span>
                {hasResult && (
                  <button type="button" className="link-btn" onClick={onBackToResults}>
                    <History size={14} />
                    Back to last scan
                  </button>
                )}
              </div>

              <h1 className="hero-title">
                See what’s <span className="grad-text">eating your disk.</span>
              </h1>
              <p className="hero-sub">
                SizeTree turns every folder on your PC into a living treemap, so you can spot the
                biggest space hogs in seconds — and clear them out safely.
              </p>

              <form className={`scan-form${inputError ? ' has-error' : ''}`} onSubmit={handleSubmit}>
                <div className="scan-input-wrap">
                  <FolderOpen size={18} className="scan-input-icon" />
                  <input
                    ref={inputRef}
                    className="scan-input"
                    value={pathInput}
                    onChange={(event) => {
                      setPathInput(event.target.value);
                      if (inputError) setInputError(false);
                    }}
                    placeholder={`Paste a path, e.g. ${placeholder}`}
                    aria-label="Folder path to analyze"
                    spellCheck={false}
                    autoComplete="off"
                  />
                </div>
                <button type="button" className="btn btn-ghost scan-browse" onClick={handleBrowse}>
                  Browse
                </button>
                <button type="submit" className="btn btn-primary scan-submit">
                  Analyze
                  <ArrowRight size={16} />
                </button>
              </form>
              <p className={`form-hint${inputError ? ' is-error' : ''}`}>
                {inputError
                  ? 'Enter a folder path, or pick a drive or folder below.'
                  : 'Tip: in Explorer, Shift + right-click a folder → “Copy as path”, then paste it here.'}
              </p>
            </div>

            <HeroPreview />
          </section>

          {drives.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <h2>
                  <HardDrive size={16} />
                  This PC
                </h2>
                <span className="section-meta">{drives.length === 1 ? '1 drive' : `${drives.length} drives`}</span>
              </div>
              <div className="drive-grid">
                {drives.map((drive) => {
                  const ratio = drive.total > 0 ? drive.used / drive.total : 0;
                  const tone = ratio >= 0.88 ? 'critical' : ratio >= 0.72 ? 'warn' : 'ok';
                  return (
                    <button
                      key={drive.path}
                      type="button"
                      className={`drive-card tone-${tone}`}
                      onClick={() => onStartScan(drive.path)}
                      title={`Analyze ${drive.path}`}
                    >
                      <div className="drive-top">
                        <span className="drive-icon">
                          <HardDrive size={20} />
                        </span>
                        <div className="drive-title">
                          <span className="drive-name">Local Disk</span>
                          <span className="drive-letter">{drive.letter}</span>
                        </div>
                        <span className="drive-pct">{formatPercent(ratio, 0)} full</span>
                      </div>
                      <div className="drive-bar" role="presentation">
                        <span style={{ width: `${Math.max(ratio > 0 ? 2 : 0, Math.min(100, ratio * 100))}%` }} />
                      </div>
                      <div className="drive-meta">
                        <span><strong>{formatBytes(drive.free)}</strong> free</span>
                        <span>of {formatBytes(drive.total)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {quickFolders.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <h2>
                  <FolderOpen size={16} />
                  Jump to a folder
                </h2>
                <span className="section-meta">Common places people run out of space</span>
              </div>
              <div className="quick-grid">
                {quickFolders.map((folder) => {
                  const Icon = QUICK_ICONS[folder.icon] ?? FolderOpen;
                  const tone = QUICK_TONES[folder.icon] ?? 'indigo';
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      className="quick-card"
                      onClick={() => onStartScan(folder.path)}
                      title={folder.path}
                    >
                      <span className={`quick-icon tone-${tone}`}>
                        <Icon size={18} />
                      </span>
                      <span className="quick-text">
                        <span className="quick-name">{folder.name}</span>
                        <span className="quick-path">{folder.path}</span>
                      </span>
                      <ArrowUpRight size={16} className="quick-arrow" />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {recent.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <h2>
                  <History size={16} />
                  Recent scans
                </h2>
                <span className="section-meta">Click to scan again</span>
              </div>
              <div className="recent-grid">
                {recent.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    className="recent-card"
                    onClick={() => onStartScan(item.path)}
                    title={`Scan ${item.path} again`}
                  >
                    <span className="recent-icon">
                      <History size={16} />
                    </span>
                    <span className="recent-text">
                      <span className="recent-name">{item.name}</span>
                      <span className="recent-meta">
                        {formatBytes(item.size)} · {formatCount(item.files)} files · {formatRelativeTime(item.at)}
                      </span>
                    </span>
                    <ChevronRight size={16} className="recent-arrow" />
                  </button>
                ))}
              </div>
            </section>
          )}

          <footer className="home-footer">
            <ShieldCheck size={14} />
            <span>Everything runs locally on your PC. SizeTree never uploads file names or data.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
