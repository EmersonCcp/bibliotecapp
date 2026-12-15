import { Injectable } from '@angular/core';

export type AppTheme = 'light' | 'dark';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly storageKey = 'app_theme';
  private current: AppTheme = 'light';

  init(): void {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(this.storageKey);
    } catch {
      saved = null;
    }

    if (saved === 'dark' || saved === 'light') {
      this.apply(saved, false);
      return;
    }

    const prefersDark =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    this.apply(prefersDark ? 'dark' : 'light', false);
  }

  isDark(): boolean {
    return this.current === 'dark';
  }

  toggle(): void {
    this.apply(this.current === 'dark' ? 'light' : 'dark', true);
  }

  set(theme: AppTheme): void {
    if (theme !== this.current) {
      this.apply(theme, true);
    }
  }

  private apply(theme: AppTheme, persist: boolean): void {
    this.current = theme;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    if (persist) {
      try {
        localStorage.setItem(this.storageKey, theme);
      } catch {
        // storage not available
      }
    }
  }
}
