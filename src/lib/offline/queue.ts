/**
 * Règles pures de la file hors ligne : quoi rejouer, quoi abandonner.
 * Le stockage (IndexedDB) et le réseau sont dans `client.ts`.
 */
export type QueuedRequest = {
  id: string;
  url: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body: unknown;
  /** Clé envoyée en `Idempotency-Key` : le serveur ignore un rejeu déjà traité. */
  idempotencyKey?: string;
  label: string;
  /** Utilisateur qui a fait la saisie : elle n'est rejouée que dans sa session. */
  userId: string;
  createdAt: number;
  attempts: number;
  lastError?: string;
};

export type ReplayOutcome = 'done' | 'retry' | 'rejected';

/**
 * Après un rejeu : succès → retirée ; erreur réseau, serveur, session expirée ou
 * surcharge → on réessaie plus tard ; refus métier (400, 403, 404, 409…) → mise de
 * côté pour que l'utilisateur la corrige, sans bloquer le reste de la file.
 */
export function classifyReplay(status: number | 'network'): ReplayOutcome {
  if (status === 'network') return 'retry';
  if (status >= 200 && status < 300) return 'done';
  if (status === 401 || status === 408 || status === 425 || status === 429 || status >= 500) return 'retry';
  return 'rejected';
}

/** Les saisies sont rejouées dans l'ordre où elles ont été faites. */
export function replayOrder(items: QueuedRequest[]) {
  return [...items].sort((a, b) => a.createdAt - b.createdAt);
}

/** Seules les écritures vers l'API de l'application peuvent être mises en file. */
export function isQueueable(url: string, method: string) {
  return url.startsWith('/api/') && !url.startsWith('/api/auth/') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method.toUpperCase());
}

/** Saisies à rejouer pour l'utilisateur connecté, dans l'ordre. */
export function replayableFor(items: QueuedRequest[], userId: string) {
  return replayOrder(items.filter((item) => item.userId === userId));
}
