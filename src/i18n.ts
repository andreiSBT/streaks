// Translations. English text is the key: t('Skip today') returns the
// Romanian text when Romanian is on, else the English as written. Values can
// contain {placeholders}. The language is module state, like the week start,
// so pure modules (schedule, insights, reminders…) can translate too; the
// store sets it from settings during render. Pure: no React Native imports.

import { RO, RO_PLURALS } from './i18n.ro.ts';

export type Lang = 'en' | 'ro';
export type LanguageSetting = 'system' | Lang;

let current: Lang = 'en';

export function setLanguage(lang: Lang) {
  current = lang;
}

export function language(): Lang {
  return current;
}

/** The device's language, if Streaks has it; English otherwise. */
export function systemLanguage(): Lang {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('ro') ? 'ro' : 'en';
  } catch {
    return 'en';
  }
}

export function resolveLanguage(setting: LanguageSetting): Lang {
  return setting === 'system' ? systemLanguage() : setting;
}

/** Locale for dates and numbers: Romanian when Romanian is on, else the device's own. */
export function locale(): string | undefined {
  return current === 'ro' ? 'ro-RO' : undefined;
}

type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

/** Translates `text` (English) and fills its {placeholders}. */
export function t(text: string, vars?: Vars): string {
  return fill(current === 'ro' ? (RO[text] ?? text) : text, vars);
}

/** Romanian plural forms: 1 → one; 0, 2–19 and numbers ending in 01–19 → few; else → other ("20 de zile"). */
export function roForm(n: number): 0 | 1 | 2 {
  const abs = Math.abs(Math.trunc(n));
  if (abs === 1) return 0;
  const rest = abs % 100;
  return abs === 0 || (rest >= 1 && rest <= 19) ? 1 : 2;
}

/**
 * A count with the right plural: tn(3, '{n} day', '{n} days') → "3 days" /
 * "3 zile"; tn(20, …) → "20 de zile". `other` (the English plural) is the
 * key into RO_PLURALS, which holds [one, few, other].
 */
export function tn(n: number, one: string, other: string, vars?: Vars): string {
  const all = { n, ...vars };
  if (current === 'ro') {
    const forms = RO_PLURALS[other];
    if (forms) return fill(forms[roForm(n)], all);
  }
  return fill(n === 1 ? one : other, all);
}
