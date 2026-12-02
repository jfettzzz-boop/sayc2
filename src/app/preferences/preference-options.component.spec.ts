import { TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';

import { PreferenceOptionsComponent } from './preference-options.component';
import { PreferencesService, THEMES } from './preferences.service';

describe('PreferenceOptionsComponent', () => {
  function render(kind: 'language' | 'theme') {
    TestBed.configureTestingModule({
      imports: [PreferenceOptionsComponent],
      providers: [provideTranslateService(), provideIonicAngular()],
    });
    const fixture = TestBed.createComponent(PreferenceOptionsComponent);
    fixture.componentRef.setInput('kind', kind);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the languages, without swatches, and applies the one chosen', () => {
    const el = render('language');
    const setLanguage = vi.spyOn(TestBed.inject(PreferencesService), 'setLanguage').mockImplementation(() => undefined);
    const options = el.querySelectorAll<HTMLElement>('.option');
    expect(options.length).toBe(3);
    expect(el.querySelectorAll('.swatch').length).toBe(0);
    options[1].click();
    expect(setLanguage).toHaveBeenCalledWith('en');
  });

  afterEach(() => {
    document.documentElement.classList.remove('ion-palette-dark');
    document.body.className = '';
  });

  it.each(['light', 'dark'] as const)('shows each theme with its own %s colors, beside its name', (mode) => {
    document.documentElement.classList.toggle('ion-palette-dark', mode === 'dark');
    const el = render('theme');
    const swatches = el.querySelectorAll<HTMLElement>('.swatch');
    expect(swatches.length).toBe(THEMES.length);
    THEMES.forEach((theme, i) => {
      expect(swatches[i].style.getPropertyValue('--swatch-background')).toBe(theme[mode].background);
      expect(swatches[i].style.getPropertyValue('--swatch-primary')).toBe(theme[mode].primary);
    });
    expect(el.querySelectorAll('.option ion-label').length).toBe(THEMES.length);
  });

  it('gives every theme different colors', () => {
    for (const mode of ['light', 'dark'] as const) {
      expect(new Set(THEMES.map((t) => t[mode].primary + t[mode].background)).size).toBe(THEMES.length);
    }
  });

  it('applies the theme chosen', () => {
    const el = render('theme');
    const setTheme = vi.spyOn(TestBed.inject(PreferencesService), 'setTheme').mockImplementation(() => undefined);
    el.querySelectorAll<HTMLElement>('.option')[1].click();
    expect(setTheme).toHaveBeenCalledWith('theme-sunset');
  });

  it('replaces the previous theme instead of stacking them', () => {
    render('theme');
    const preferences = TestBed.inject(PreferencesService);
    preferences.setTheme('theme-purple');
    expect(document.body.classList).toContain('theme-purple');
    preferences.setTheme('theme-emerald');
    expect(document.body.classList).not.toContain('theme-purple');
    expect(document.body.classList).toContain('theme-emerald');
    preferences.setTheme('default');
    expect(document.body.className).not.toMatch(/theme-/);
  });

  it('switches to dark and back with the toggle, without closing the popover', () => {
    const el = render('theme');
    const closePopover = vi.fn();
    el.addEventListener('click', closePopover);
    const toggle = el.querySelector<HTMLElement>('.dark-toggle')!;
    const change = (checked: boolean) => toggle.dispatchEvent(new CustomEvent('ionChange', { detail: { checked } }));

    change(true);
    expect(document.documentElement.classList).toContain('ion-palette-dark');
    change(false);
    expect(document.documentElement.classList).not.toContain('ion-palette-dark');

    toggle.click();
    expect(closePopover).not.toHaveBeenCalled();
  });

  it('keeps the color when switching to dark, and dark when changing the color', () => {
    render('theme');
    const preferences = TestBed.inject(PreferencesService);
    preferences.setTheme('theme-purple');
    preferences.setDark(true);
    expect(document.body.classList).toContain('theme-purple');
    preferences.setTheme('theme-emerald');
    expect(document.documentElement.classList).toContain('ion-palette-dark');
  });
});
