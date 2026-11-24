/** Outils statistiques simples, sans dépendance, utilisés par le moteur d'intelligence. */

export const DAY_MS = 24 * 60 * 60 * 1000;

export function sum(values: readonly number[]) {
  return values.reduce((total, value) => total + value, 0);
}

export function mean(values: readonly number[]) {
  return values.length ? sum(values) / values.length : 0;
}

export function stdDev(values: readonly number[]) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(sum(values.map((value) => (value - average) ** 2)) / (values.length - 1));
}

export function median(values: readonly number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function daysBetween(from: Date, to: Date) {
  return (to.getTime() - from.getTime()) / DAY_MS;
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

/**
 * Regroupe des événements datés en séries régulières (jours ou semaines),
 * de la plus ancienne à la plus récente ; la dernière période se termine à `now`.
 */
export function bucketSeries(events: readonly { date: Date; value: number }[], now: Date, periods: number, periodDays: number) {
  const series = Array.from({ length: periods }, () => 0);
  const end = now.getTime();
  for (const event of events) {
    const age = (end - event.date.getTime()) / (periodDays * DAY_MS);
    if (age < 0 || age >= periods) continue;
    series[periods - 1 - Math.floor(age)] += event.value;
  }
  return series;
}

/**
 * Lissage exponentiel double de Holt (niveau + tendance), adapté aux petites séries.
 * Renvoie les prévisions pour les `horizon` périodes suivantes, jamais négatives.
 */
export function holtForecast(series: readonly number[], horizon: number, alpha = 0.5, beta = 0.3) {
  if (!series.length) return Array.from({ length: horizon }, () => 0);
  if (series.length === 1) return Array.from({ length: horizon }, () => Math.max(0, series[0]));
  let level = series[0];
  let trend = series[1] - series[0];
  for (let index = 1; index < series.length; index += 1) {
    const previousLevel = level;
    level = alpha * series[index] + (1 - alpha) * (level + trend);
    trend = beta * (level - previousLevel) + (1 - beta) * trend;
  }
  return Array.from({ length: horizon }, (_, step) => Math.max(0, level + (step + 1) * trend));
}

/** Écart d'une valeur à une référence, en nombre d'écarts-types (0 si la référence est plate). */
export function zScore(value: number, reference: readonly number[]) {
  const deviation = stdDev(reference);
  if (deviation === 0) return 0;
  return (value - mean(reference)) / deviation;
}

export function normalizeLabel(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function round(value: number, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
