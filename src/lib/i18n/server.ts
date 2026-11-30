import { cookies } from 'next/headers';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, type Locale } from './config';
import { translate } from './translate';

export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Traducteur côté serveur : `const t = await getTranslator(); t('Caisse')`. */
export async function getTranslator() {
  const locale = await getLocale();
  return (text: string) => translate(locale, text);
}
