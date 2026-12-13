export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'accounting_ai_theme';

export function resolveInitialTheme(stored: string | null | undefined): ThemeMode {
  return stored === 'light' ? 'light' : 'dark';
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function readStoredTheme(): ThemeMode {
  try {
    if (typeof window === 'undefined') return 'dark';
    return resolveInitialTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'dark';
  }
}

export function applyTheme(mode: ThemeMode): void {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(mode);
    root.dataset.theme = mode;
    root.style.colorScheme = mode;
  }

  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage access errors in restricted browser contexts.
  }
}
