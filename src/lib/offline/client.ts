'use client';

import { classifyReplay, isQueueable, replayableFor, replayOrder, type QueuedRequest } from './queue';

/**
 * Mode hors ligne côté appareil : les saisies faites sans réseau sont gardées
 * dans IndexedDB puis rejouées automatiquement au retour du réseau. Chaque saisie
 * porte un identifiant client (`clientId`) pour que le serveur ignore un doublon.
 */
const DB_NAME = 'aulia-flow-offline';
const STORE = 'queue';
const REJECTED = 'rejected';
export const QUEUE_EVENT = 'aulia-offline-queue';

let currentUser = '';
/** Appelé par le synchroniseur avec l'utilisateur de la session ouverte. */
export function setOfflineUser(userId: string) {
  currentUser = userId;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(REJECTED)) db.createObjectStore(REJECTED, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(store: string, mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

const notify = () => window.dispatchEvent(new Event(QUEUE_EVENT));

async function allQueued() {
  return replayOrder(await run<QueuedRequest[]>(STORE, 'readonly', (s) => s.getAll() as IDBRequest<QueuedRequest[]>));
}

/** Saisies en attente de l'utilisateur connecté. */
export async function listQueued(): Promise<QueuedRequest[]> {
  return replayableFor(await allQueued(), currentUser);
}

export async function listRejected(): Promise<QueuedRequest[]> {
  const rows = await run<QueuedRequest[]>(REJECTED, 'readonly', (s) => s.getAll() as IDBRequest<QueuedRequest[]>);
  return rows.filter((row) => row.userId === currentUser);
}

export async function discardRejected(id: string) {
  await run(REJECTED, 'readwrite', (s) => s.delete(id));
  notify();
}

async function enqueue(item: Omit<QueuedRequest, 'id' | 'createdAt' | 'attempts' | 'userId'>) {
  const record: QueuedRequest = { ...item, userId: currentUser, id: crypto.randomUUID(), createdAt: Date.now(), attempts: 0 };
  await run(STORE, 'readwrite', (s) => s.put(record));
  notify();
  // Demande au service worker de synchroniser dès que possible (si le navigateur le permet).
  navigator.serviceWorker?.ready
    .then((registration) => (registration as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }).sync?.register('aulia-flow-sync'))
    .catch(() => undefined);
  return record;
}

function headersFor(idempotencyKey: string | undefined, client: string): Record<string, string> {
  return { 'Content-Type': 'application/json', 'X-Aulia-Client': client, ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) };
}

export type SubmitResult = { status: 'sent'; ok: boolean; httpStatus: number; json: unknown } | { status: 'queued'; id: string };

/** Envoie une écriture ; sans réseau, la met en file pour plus tard. */
export async function submitOrQueue(request: {
  url: string;
  method: QueuedRequest['method'];
  body: unknown;
  label: string;
  idempotencyKey?: string;
}): Promise<SubmitResult> {
  const queueable = isQueueable(request.url, request.method) && typeof indexedDB !== 'undefined' && currentUser !== '';
  if (queueable && !navigator.onLine) return { status: 'queued', id: (await enqueue(request)).id };
  try {
    const response = await fetch(request.url, {
      method: request.method,
      headers: headersFor(request.idempotencyKey, 'flow'),
      body: JSON.stringify(request.body)
    });
    return { status: 'sent', ok: response.ok, httpStatus: response.status, json: await response.json().catch(() => ({})) };
  } catch (error) {
    if (!queueable) throw error;
    return { status: 'queued', id: (await enqueue(request)).id };
  }
}

let flushing: Promise<{ sent: number; rejected: number; remaining: number }> | null = null;

/** Rejoue la file dans l'ordre. Une seule synchronisation à la fois. */
export function flushQueue() {
  if (!flushing) flushing = doFlush().finally(() => (flushing = null));
  return flushing;
}

async function doFlush() {
  let sent = 0;
  let rejected = 0;
  const items = await listQueued();
  for (const item of items) {
    let status: number | 'network';
    let error = '';
    try {
      const response = await fetch(item.url, {
        method: item.method,
        headers: headersFor(item.idempotencyKey, 'flow-sync'),
        body: JSON.stringify(item.body)
      });
      status = response.status;
      if (!response.ok) error = ((await response.json().catch(() => ({}))) as { error?: string }).error ?? `Erreur ${response.status}`;
    } catch {
      status = 'network';
    }
    const outcome = classifyReplay(status);
    if (outcome === 'done') {
      await run(STORE, 'readwrite', (s) => s.delete(item.id));
      sent += 1;
    } else if (outcome === 'rejected') {
      await run(STORE, 'readwrite', (s) => s.delete(item.id));
      await run(REJECTED, 'readwrite', (s) => s.put({ ...item, lastError: error }));
      rejected += 1;
    } else {
      await run(STORE, 'readwrite', (s) => s.put({ ...item, attempts: item.attempts + 1, lastError: error || 'Réseau indisponible' }));
      // Réseau toujours absent : inutile d'essayer les suivantes.
      if (status === 'network') break;
    }
  }
  notify();
  return { sent, rejected, remaining: (await listQueued()).length };
}
