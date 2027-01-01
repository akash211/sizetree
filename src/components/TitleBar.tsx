import type { ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { Theme } from '../types';
import Logo from './Logo';

interface TitleBarProps {
  center?: ReactNode;
  actions?: ReactNode;
}

export default function TitleBar({ center, actions }: TitleBarProps) {
  return (
    <header className="titlebar">
      <div className="titlebar-brand">
        <Logo size={26} />
        <span className="brand-name">SizeTree</span>
      </div>
      <div className="titlebar-center">{center}</div>
      <div className="titlebar-actions">{actions}</div>
    </header>
  );
}

export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className="tb-icon-btn"
      onClick={onToggle}
      title={`Switch to ${next} theme`}
      aria-label={`Switch to ${next} theme`}
    >
      {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
