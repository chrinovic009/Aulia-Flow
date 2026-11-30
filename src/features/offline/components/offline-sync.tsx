'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { discardRejected, flushQueue, listQueued, listRejected, QUEUE_EVENT, setOfflineUser } from '@/lib/offline/client';
import type { QueuedRequest } from '@/lib/offline/queue';

const RETRY_MS = 30_000;

/**
 * Indicateur et moteur de synchronisation : enregistre le service worker, suit
 * l'état du réseau et rejoue les saisies gardées sur l'appareil.
 */
export function OfflineSync({ userId }: { userId: string }) {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState<QueuedRequest[]>([]);
  const [rejected, setRejected] = useState<QueuedRequest[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (typeof indexedDB === 'undefined') return;
    try {
      const [queued, refused] = await Promise.all([listQueued(), listRejected()]);
      setPending(queued);
      setRejected(refused);
    } catch {
      // Navigation privée sans IndexedDB : le mode hors ligne est simplement indisponible.
    }
  }, []);

  const sync = useCallback(async () => {
    if (!navigator.onLine || typeof indexedDB === 'undefined') return;
    setSyncing(true);
    try {
      const result = await flushQueue();
      if (result.sent > 0) router.refresh();
    } catch {
      /* nouvel essai au prochain passage */
    } finally {
      setSyncing(false);
      refresh();
    }
  }, [refresh, router]);

  useEffect(() => {
    setOfflineUser(userId);
    setOnline(navigator.onLine);
    refresh();
    sync();
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => undefined);

    const goOnline = () => {
      setOnline(true);
      sync();
    };
    const goOffline = () => setOnline(false);
    const onMessage = (event: MessageEvent) => event.data?.type === 'aulia-flow-sync' && sync();
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener(QUEUE_EVENT, refresh);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    const timer = window.setInterval(sync, RETRY_MS);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener(QUEUE_EVENT, refresh);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
      window.clearInterval(timer);
    };
  }, [userId, refresh, sync]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => panel.current && !panel.current.contains(event.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const count = pending.length;
  if (online && count === 0 && rejected.length === 0 && !syncing) return null;

  const tone = !online ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : rejected.length ? 'bg-destructive/15 text-destructive' : 'bg-primary/10 text-primary';
  const label = !online ? (count ? `Hors ligne · ${count} en attente` : 'Hors ligne') : syncing ? 'Synchronisation…' : rejected.length ? `${rejected.length} à revoir` : `${count} en attente`;

  return (
    <div className='relative' ref={panel}>
      <button
        type='button'
        onClick={() => setOpen((value) => !value)}
        className={`flex h-8 items-center gap-2 rounded-full px-3 text-xs font-medium transition-colors ${tone}`}
        aria-live='polite'
      >
        <span className={`size-2 rounded-full ${online ? 'bg-current' : 'animate-pulse bg-amber-500'} ${syncing ? 'animate-ping' : ''}`} />
        <span className='hidden sm:inline'>{label}</span>
        <span className='sm:hidden'>{count || rejected.length || ''}</span>
      </button>
      {open ? (
        <div className='bg-popover text-popover-foreground af-rise absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1rem)] rounded-xl border p-3 shadow-lg'>
          <p className='text-sm font-medium'>{online ? 'Réseau disponible' : 'Pas de réseau'}</p>
          <p className='text-muted-foreground mb-3 text-xs'>
            {online
              ? 'Les saisies faites hors ligne sont envoyées automatiquement.'
              : 'Continuez à travailler : les pages déjà ouvertes restent consultables et vos saisies seront envoyées au retour du réseau.'}
          </p>
          {count ? (
            <div className='mb-3 space-y-1'>
              <p className='text-xs font-medium uppercase opacity-70'>En attente</p>
              {pending.slice(0, 8).map((item) => (
                <div key={item.id} className='flex justify-between gap-2 text-xs'>
                  <span className='truncate'>{item.label}</span>
                  <span className='text-muted-foreground shrink-0'>{new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' }).format(item.createdAt)}</span>
                </div>
              ))}
            </div>
          ) : null}
          {rejected.length ? (
            <div className='mb-3 space-y-2'>
              <p className='text-destructive text-xs font-medium uppercase'>Refusées par le serveur</p>
              {rejected.map((item) => (
                <div key={item.id} className='bg-destructive/5 rounded-md p-2 text-xs'>
                  <div className='font-medium'>{item.label}</div>
                  <div className='text-muted-foreground'>{item.lastError}</div>
                  <button type='button' className='mt-1 underline' onClick={() => discardRejected(item.id)}>
                    Retirer (à ressaisir)
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {online && count ? (
            <button type='button' className='bg-primary text-primary-foreground w-full rounded-md py-1.5 text-xs font-medium' onClick={sync} disabled={syncing}>
              Synchroniser maintenant
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
