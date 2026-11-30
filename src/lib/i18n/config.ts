export const LOCALE_COOKIE = 'aulia_locale';
export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
/** Le français est la langue par défaut. */
export const DEFAULT_LOCALE: Locale = 'fr';
export const isLocale = (value: unknown): value is Locale => value === 'fr' || value === 'en';
