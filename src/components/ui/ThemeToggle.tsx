import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../../utils/theme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  className?: string;
}

export default function ThemeToggle({ theme, onToggle, className = '' }: ThemeToggleProps) {
  const isDark = theme === 'dark';
  const label = isDark ? 'Passer en mode clair' : 'Passer en mode sombre';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      data-testid="theme-toggle"
      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition whitespace-nowrap shrink-0 ${
        isDark
          ? 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:bg-slate-800 hover:text-white'
          : 'border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 hover:text-slate-950'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-300" />
      ) : (
        <Moon className="h-4 w-4 text-indigo-600" />
      )}
      <span className="hidden sm:inline">{isDark ? 'Clair' : 'Sombre'}</span>
    </button>
  );
}
