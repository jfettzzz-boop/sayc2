import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

export const LANGUAGES = [
  { code: 'es', label: 'Español (ES)' },
  { code: 'en', label: 'English (EN)' },
  { code: 'fr', label: 'Français (FR)' },
];

// The colors repeat global.scss and Ionic's palettes, to preview a theme before it's applied.
export const THEMES = [
  {
    id: 'default',
    labelKey: 'theme_blue',
    light: { background: '#ffffff', primary: '#0054e9' },
    dark: { background: '#121212', primary: '#4d8dff' },
  },
  {
    id: 'theme-sunset',
    labelKey: 'theme_sunset',
    light: { background: '#fffaf5', primary: '#c2410c' },
    dark: { background: '#17110d', primary: '#fb923c' },
  },
  {
    id: 'theme-emerald',
    labelKey: 'theme_emerald',
    light: { background: '#f4fbf7', primary: '#047857' },
    dark: { background: '#0c1511', primary: '#34d399' },
  },
  {
    id: 'theme-purple',
    labelKey: 'theme_purple',
    light: { background: '#faf7fd', primary: '#7e22ce' },
    dark: { background: '#140f1a', primary: '#c084fc' },
  },
];

const THEME_CLASSES = THEMES.map((t) => t.id).filter((id) => id.startsWith('theme-'));

/** Language and theme changes, shared by the side menu and the login page. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly translate = inject(TranslateService);

  /** Whether the color theme shows its dark version. */
  readonly isDark = signal(document.documentElement.classList.contains('ion-palette-dark'));

  setLanguage(code: string) {
    this.translate.use(code);
  }

  /** Changes the color only: light or dark stays as it was. */
  setTheme(theme: string) {
    document.body.classList.remove(...THEME_CLASSES);
    if (THEME_CLASSES.includes(theme)) document.body.classList.add(theme);
  }

  /** Changes between light and dark, keeping the color. */
  setDark(isDark: boolean) {
    document.documentElement.classList.toggle('ion-palette-dark', isDark);
    this.isDark.set(isDark);
  }
}
