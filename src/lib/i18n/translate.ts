import { EN } from './en';
import type { Locale } from './config';

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Traduit un texte français ; sans traduction connue, le texte reste en français. */
export function translate(locale: Locale, text: string): string {
  if (locale === 'fr' || !text) return text;
  const key = normalize(text);
  const direct = EN[key];
  if (direct) return text.replace(key, direct);
  for (const [pattern, render] of EN_PATTERNS) {
    const match = pattern.exec(key);
    if (match) return render(...match.slice(1));
  }
  return text;
}

/** Textes avec une partie variable (nombres, noms). */
export const EN_PATTERNS: [RegExp, (...parts: string[]) => string][] = [
  [/^(\d+) fiches?$/, (n) => `${n} record${n === '1' ? '' : 's'}`],
  [/^(\d+) champs$/, (n) => `${n} fields`],
  [/^(\d+) employés?$/, (n) => `${n} employee${n === '1' ? '' : 's'}`],
  [/^(\d+) comptes?$/, (n) => `${n} account${n === '1' ? '' : 's'}`],
  [/^(\d+) en stock$/, (n) => `${n} in stock`],
  [/^(\d+) en attente$/, (n) => `${n} pending`],
  [/^Hors ligne · (\d+) en attente$/, (n) => `Offline · ${n} pending`],
  [/^(\d+) à revoir$/, (n) => `${n} to review`],
  [/^Encaisser (.+)$/, (amount) => `Charge ${amount}`],
  [/^Paie (\d{4}-\d{2})$/, (p) => `Payroll ${p}`],
  [/^Espace (.+)$/, (name) => `${translateWord(name)} workspace`],
  [/^Saisie des (.+)$/, (name) => `${translateWord(name)} entry`],
  [/^Commandes (.+)$/, (name) => `${translateWord(name)} orders`],
  [/^Créances (.+)$/, (name) => `${translateWord(name)} receivables`],
  [/^Stocks & (.+)$/, (name) => `Stock & ${translateWord(name)}`],
  [/^(.+) & rendement$/, (name) => `${translateWord(name)} & yield`],
  [/^(.+) & incidents$/, (name) => `${translateWord(name)} & incidents`],
  [/^Nouvelle fiche · (.+)$/, (name) => `New record · ${name}`],
  [/^Modifier « (.+) »$/, (name) => `Edit “${name}”`]
];

function translateWord(word: string) {
  return EN[normalize(word)] ?? EN[normalize(word.charAt(0).toUpperCase() + word.slice(1))]?.toLowerCase() ?? word;
}
