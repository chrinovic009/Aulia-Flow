'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';
import { ACTION_PATH } from '@/lib/anima/actions';
import type { Proposal } from '@/lib/anima/prepare';

/**
 * ANIMA dans Aulia Flow : orbe vivante aux couleurs du thème actif (clair ou sombre,
 * Ivoire, Noir, Royal…) et fenêtre de conversation, au clavier ou à la voix.
 */

type Mode = 'idle' | 'listening' | 'thinking' | 'speaking';
type ActionState = 'pending' | 'running' | 'done' | 'error' | 'cancelled';
type CardAction = Proposal & { state?: ActionState; result?: string };
type Msg = { role: 'user' | 'assistant'; content: string; links?: { label: string; href: string }[]; actions?: CardAction[]; error?: boolean; note?: boolean };

export interface AnimaFlowProps {
  userId: string;
  firstName: string;
  role: string;
  organizationName: string;
  modules: string[];
}

function suggestions(role: string, modules: string[]): string[] {
  const has = (k: string) => modules.includes(k);
  const list: Record<string, (string | false)[]> = {
    DG: ['Quelles sont mes alertes critiques aujourd’hui ?', has('finance') && 'Résume la trésorerie des 30 derniers jours', has('inventory') && 'Quelles références risquent la rupture ?', has('sales') && 'Qui sont mes meilleurs clients ce mois-ci ?'],
    MANAGER: ['Qu’est-ce qui demande mon attention aujourd’hui ?', has('inventory') && 'Quelles références sont sous le seuil ?', has('sales') && 'Combien de commandes sont en cours ?', has('production') && 'Comment s’est passée la production cette semaine ?'],
    FINANCE: [(has('finance') || has('sales')) && 'Quelles créances sont échues ?', has('finance') && 'Encaissements et dépenses des 7 derniers jours', 'Y a-t-il des alertes pour la finance ?'],
    PRODUCTION: [has('production') && 'Taux de rebut par ligne cette semaine', has('maintenance') && 'Quels arrêts ont coûté le plus de temps ?', has('inventory') && 'Quels intrants vont manquer ?'],
    MARKETING: [has('sales') && 'Mes meilleurs clients des 30 derniers jours', has('sales') && 'Prévision de la demande pour le mois prochain', 'Quels clients réguliers décrochent ?'],
    LOGISTICS: [has('inventory') && 'Quelles références sont sous le seuil ?', has('sales') && 'Livraisons de la semaine par référence', 'Où saisir un bon de sortie ?'],
    DEPOT: [has('inventory') && 'Quel est le stock physique sous le seuil ?', 'Y a-t-il des écarts d’inventaire ?', 'Où faire la clôture de poste ?']
  };
  return (list[role] ?? []).filter((s): s is string => Boolean(s)).slice(0, 4);
}

/* ------------------------------------------------------------------ orbe */

type RGB = [number, number, number];
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const mix = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k)) as RGB;

/** Couleurs du thème actif, lues sur les variables CSS (OKLCH converties par le navigateur). */
function readTheme(probe: HTMLElement) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const rgb = (value: string): RGB => {
    c.clearRect(0, 0, 1, 1);
    c.fillStyle = '#000';
    c.fillStyle = value;
    c.fillRect(0, 0, 1, 1);
    const d = c.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  };
  const style = getComputedStyle(probe);
  probe.style.color = 'var(--primary)';
  const primary = rgb(getComputedStyle(probe).color);
  probe.style.color = 'var(--background)';
  const bg = rgb(getComputedStyle(probe).color);
  void style;
  const light = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 140;
  return { primary, bg, light };
}

function useOrb(canvas: React.RefObject<HTMLCanvasElement | null>, size: number, mode: React.RefObject<Mode>, level: React.RefObject<number>) {
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.round(size * dpr);
    const ctx = cv.getContext('2d')!;
    const probe = document.createElement('span');
    probe.style.display = 'none';
    document.body.appendChild(probe);
    let theme = readTheme(probe);
    const refresh = window.setInterval(() => (theme = readTheme(probe)), 1200);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const slow = reduce ? 0.2 : 1;
    const w8 = { idle: 1, listening: 0, thinking: 0, speaking: 0 } as Record<Mode, number>;
    const sparks = Array.from({ length: 6 }, (_, s) => ({ a: Math.random() * 6.28, r: 0.92 + Math.random() * 0.2, v: (0.00014 + Math.random() * 0.00018) * (s % 2 ? 1 : -1), z: Math.random() * 6.28 }));
    let amp = 0;
    let lv = 0;
    let raf = 0;
    const frame = (t: number) => {
      (Object.keys(w8) as Mode[]).forEach((m) => (w8[m] += ((mode.current === m ? 1 : 0) - w8[m]) * 0.07));
      lv += (Math.min(1, (level.current ?? 0) * 4) - lv) * 0.15;
      const target = mode.current === 'speaking' ? 0.45 + 0.35 * Math.abs(Math.sin(t / 170)) * (0.7 + 0.3 * Math.sin(t / 53)) : 0;
      amp += (target - amp) * 0.15;
      const { primary: P, light } = theme;
      const white: RGB = [255, 255, 255];
      const black: RGB = [8, 10, 14];
      const bright = mix(P, white, light ? 0.25 : 0.45);
      const deep = mix(P, black, light ? 0.35 : 0.7);
      const spark = light ? mix(P, black, 0.45) : mix(P, white, 0.7);
      const w = cv.width;
      const C = w / 2;
      const lw = w / 110;
      const breath = 0.5 + 0.5 * Math.sin((t / 820) * slow);
      const core = C * 0.42 * (1 + 0.045 * (breath - 0.5) * 2 * (reduce ? 0.3 : 1) + 0.05 * amp * w8.speaking + 0.04 * lv * w8.listening);
      const ring = C * 0.54;
      ctx.clearRect(0, 0, w, w);

      const halo = (light ? 0.18 : 0.26) + 0.15 * breath + 0.3 * amp * w8.speaking + 0.35 * lv * w8.listening + 0.12 * w8.thinking;
      const g0 = ctx.createRadialGradient(C, C, core * 0.7, C, C, C);
      g0.addColorStop(0, rgba(P, halo));
      g0.addColorStop(0.55, rgba(P, halo * 0.35));
      g0.addColorStop(1, rgba(P, 0));
      ctx.fillStyle = g0;
      ctx.fillRect(0, 0, w, w);

      sparks.forEach((p, i) => {
        const a = p.a + t * p.v * (1 + 2 * w8.thinking) * slow;
        const rr = ring * p.r + Math.sin(t / 1300 + p.z) * C * 0.02;
        ctx.beginPath();
        ctx.arc(C + Math.cos(a) * rr, C + Math.sin(a) * rr * 0.92, lw * (0.8 + (i % 3) * 0.3), 0, 6.2832);
        ctx.fillStyle = rgba(spark, 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t / 900 + p.z)));
        ctx.fill();
      });

      const body = ctx.createRadialGradient(C - core * 0.35, C - core * 0.42, core * 0.05, C, C, core);
      if (light) {
        body.addColorStop(0, '#ffffff');
        body.addColorStop(0.6, rgba(mix(P, white, 0.85), 1));
        body.addColorStop(1, rgba(mix(P, white, 0.55), 1));
      } else {
        body.addColorStop(0, rgba(mix(deep, white, 0.12), 1));
        body.addColorStop(0.6, rgba(deep, 1));
        body.addColorStop(1, rgba(mix(deep, black, 0.6), 1));
      }
      ctx.beginPath();
      ctx.arc(C, C, core, 0, 6.2832);
      ctx.fillStyle = body;
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(C, C, core, 0, 6.2832);
      ctx.clip();
      const ang = (t / 9000) * slow + (w8.thinking * t) / 1700 + (w8.speaking * t) / 2600;
      const glow = (light ? 0.36 : 0.34) + 0.2 * breath + 0.35 * amp * w8.speaking + 0.3 * lv * w8.listening + 0.15 * w8.thinking;
      for (let k = 0; k < 2; k++) {
        const gx = C + Math.cos(ang + k * 3.1) * core * 0.34;
        const gy = C + core * 0.18 + Math.sin(ang * 1.3 + k * 2) * core * 0.24;
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, core * (k ? 0.8 : 1.05));
        g.addColorStop(0, rgba(k ? P : bright, glow * (k ? 0.7 : 1)));
        g.addColorStop(0.5, rgba(P, glow * 0.35));
        g.addColorStop(1, rgba(P, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, w);
      }
      const hl = ctx.createRadialGradient(C - core * 0.4, C - core * 0.45, 0, C - core * 0.4, C - core * 0.45, core * 0.6);
      hl.addColorStop(0, light ? 'rgba(255,255,255,.8)' : 'rgba(255,255,255,.2)');
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hl;
      ctx.fillRect(0, 0, w, w);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(C, C, core, 0, 6.2832);
      ctx.strokeStyle = rgba(P, light ? 0.6 : 0.45);
      ctx.lineWidth = lw * 0.7;
      ctx.stroke();

      const a2 = C * 0.035 * amp * w8.speaking + C * 0.06 * lv * w8.listening;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const th = (i / 120) * 6.2832;
        const rr2 = ring + a2 * (Math.sin(th * 6 + t / 240) * 0.6 + Math.sin(th * 3 - t / 380) * 0.4);
        const x = C + Math.cos(th) * rr2;
        const y = C + Math.sin(th) * rr2;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = rgba(light ? mix(P, black, 0.15) : P, 0.5 + 0.25 * breath + 0.2 * (w8.speaking + w8.listening));
      ctx.lineWidth = lw * (1 + 0.8 * (w8.speaking + w8.listening));
      ctx.stroke();

      const arc = (from: number, len: number, alpha: number, width: number) => {
        ctx.beginPath();
        ctx.arc(C, C, ring, from, from + len);
        ctx.strokeStyle = rgba(spark, alpha);
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.stroke();
      };
      if (w8.idle > 0.02) arc((t / 7000) * 6.2832 * slow - 1.57, 0.55, 0.6 * w8.idle, lw * 1.6);
      if (w8.thinking > 0.02) for (let q = 0; q < 3; q++) arc((t / 1500) * slow + q * 2.094 - 0.6, 0.6, 0.5 * w8.thinking, lw * 1.5);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(refresh);
      probe.remove();
    };
  }, [canvas, size, mode, level]);
}

function Orb({ size, mode, level, className }: { size: number; mode: React.RefObject<Mode>; level: React.RefObject<number>; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useOrb(ref, size, mode, level);
  return <canvas ref={ref} aria-hidden='true' className={className} style={{ width: size, height: size, display: 'block' }} />;
}

/* ------------------------------------------------------------------ texte */

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((\/dashboard[^)\s]*)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={`${key}b${i++}`}>{m[1]}</strong>);
    else
      out.push(
        <Link key={`${key}l${i++}`} href={m[3]} className='text-primary font-medium underline underline-offset-2'>
          {m[2]}
        </Link>
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function RichText({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, b) => {
        const lines = block.split('\n').filter((l) => l.trim());
        const bullets = lines.length > 0 && lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l));
        if (bullets)
          return (
            <ul key={b} className='my-1.5 list-disc space-y-1 ps-5'>
              {lines.map((l, i) => (
                <li key={i}>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''), `${b}.${i}`)}</li>
              ))}
            </ul>
          );
        return (
          <p key={b} className='my-1.5 first:mt-0 last:mb-0'>
            {lines.map((l, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {inline(l.replace(/^#+\s*/, ''), `${b}.${i}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </>
  );
}

const plain = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_#`>]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .trim();

/* ------------------------------------------------------------------ voix */

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

function recognitionCtor(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function frenchVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const fr = voices.filter((v) => v.lang?.toLowerCase().startsWith('fr'));
  return fr.find((v) => /hortense|denise|julie|amelie|audrey|google/i.test(v.name)) ?? fr[0];
}

/* ------------------------------------------------------------------ confirmation */

function ActionCard({ action, onConfirm, onCancel }: { action: CardAction; onConfirm: () => void; onCancel: () => void }) {
  const state = action.state ?? 'pending';
  const nav = action.action === 'ouvrir_page';
  return (
    <div className={cn('bg-background mt-2 rounded-xl border p-3', action.danger ? 'border-destructive/50' : 'border-primary/40', state === 'cancelled' && 'opacity-50')}>
      <p className='flex items-center gap-1.5 text-[13px] font-semibold'>
        {action.danger ? <Icons.warning className='text-destructive size-4' /> : <Icons.sparkles className='text-primary size-4' />}
        {action.titre}
      </p>
      {action.lignes.length > 0 && (
        <dl className='mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs'>
          {action.lignes.map((l, i) => (
            <Fragment key={i}>
              <dt className='text-muted-foreground'>{l.label}</dt>
              <dd className='font-medium break-words'>{l.valeur}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      {action.danger && state === 'pending' && <p className='text-destructive mt-2 text-xs'>Action définitive : vérifiez avant de confirmer.</p>}
      <div className='mt-3 flex items-center gap-2'>
        {state === 'pending' || state === 'error' ? (
          <>
            <button type='button' onClick={onConfirm} className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold', action.danger ? 'bg-destructive text-white' : 'bg-primary text-primary-foreground')}>
              {nav ? 'Ouvrir' : state === 'error' ? 'Réessayer' : 'Confirmer'}
            </button>
            {state === 'pending' && (
              <button type='button' onClick={onCancel} className='text-muted-foreground hover:bg-muted rounded-lg px-3 py-1.5 text-xs'>
                Annuler
              </button>
            )}
          </>
        ) : state === 'running' ? (
          <span className='text-muted-foreground text-xs'>Enregistrement…</span>
        ) : state === 'done' ? (
          <span className='text-primary flex items-center gap-1 text-xs font-semibold'>
            <Icons.check className='size-3.5' /> {action.result ?? 'Fait'}
          </span>
        ) : (
          <span className='text-muted-foreground text-xs'>Annulée</span>
        )}
      </div>
      {state === 'error' && action.result && <p className='text-destructive mt-2 text-xs'>{action.result}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ composant */

export function AnimaFlow({ userId, firstName, role, organizationName, modules }: AnimaFlowProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakAloud, setSpeakAloud] = useState(false);
  const [interim, setInterim] = useState('');
  const mode = useRef<Mode>('idle');
  const level = useRef(0);
  const recog = useRef<Recognition | null>(null);
  const audio = useRef<{ stream: MediaStream; ctx: AudioContext; raf: number } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const storeKey = `anima-flow:${userId}`;
  const chips = suggestions(role, modules);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storeKey);
      if (saved) setMessages((JSON.parse(saved) as Msg[]).map((m) => (m.actions ? { ...m, actions: m.actions.map((a) => (a.state === 'running' ? { ...a, state: 'pending' as const } : a)) } : m)));
      setSpeakAloud(localStorage.getItem('anima-flow:voix') === '1');
    } catch {
      /* stockage indisponible */
    }
    window.speechSynthesis?.getVoices();
  }, [storeKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storeKey, JSON.stringify(messages.slice(-30)));
    } catch {
      /* stockage indisponible */
    }
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [messages, storeKey]);

  const stopAudio = useCallback(() => {
    if (audio.current) {
      cancelAnimationFrame(audio.current.raf);
      audio.current.stream.getTracks().forEach((t) => t.stop());
      void audio.current.ctx.close().catch(() => undefined);
      audio.current = null;
    }
    level.current = 0;
  }, []);

  const speak = useCallback((text: string, done?: () => void) => {
    const synth = window.speechSynthesis;
    if (!synth) return done?.();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(plain(text).slice(0, 1200));
    u.lang = 'fr-FR';
    u.rate = 1;
    const v = frenchVoice();
    if (v) u.voice = v;
    u.onstart = () => (mode.current = 'speaking');
    u.onend = u.onerror = () => {
      mode.current = 'idle';
      done?.();
    };
    mode.current = 'speaking';
    synth.speak(u);
  }, []);

  const send = useCallback(
    async (text: string, voice = false) => {
      const message = text.trim();
      if (!message || busy) return;
      const history = messages.filter((m) => !m.error).slice(-12).map(({ role: r, content }) => ({ role: r, content }));
      setMessages((prev) => [...prev, { role: 'user', content: message }]);
      setInput('');
      setBusy(true);
      mode.current = 'thinking';
      try {
        const res = await fetch('/api/anima/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, history, voice })
        });
        const data = (await res.json().catch(() => ({}))) as { reply?: string; links?: Msg['links']; actions?: Proposal[]; error?: string };
        if (!res.ok || !data.reply) throw new Error(data.error || 'ANIMA ne parvient pas à répondre pour le moment.');
        setMessages((prev) => [...prev, { role: 'assistant', content: data.reply as string, links: data.links, actions: data.actions?.map((a) => ({ ...a, state: 'pending' as const })) }]);
        if (voice || speakAloud) speak(data.reply);
        else mode.current = 'idle';
      } catch (err) {
        setMessages((prev) => [...prev, { role: 'assistant', content: (err as Error).message, error: true }]);
        mode.current = 'idle';
      } finally {
        setBusy(false);
      }
    },
    [busy, messages, speak, speakAloud]
  );

  const patchAction = useCallback((id: string, change: Partial<CardAction>) => {
    setMessages((prev) => prev.map((m) => (m.actions?.some((a) => a.id === id) ? { ...m, actions: m.actions.map((a) => (a.id === id ? { ...a, ...change } : a)) } : m)));
  }, []);

  /** Exécutée seulement par le clic « Confirmer » : même route et mêmes droits que le formulaire. */
  const execute = useCallback(
    async (action: CardAction) => {
      if (action.state === 'running' || action.state === 'done') return;
      if (action.action === 'ouvrir_page') {
        patchAction(action.id, { state: 'done', result: 'Page ouverte' });
        router.push(action.path);
        return;
      }
      if (!ACTION_PATH.test(action.path) || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(action.method)) {
        patchAction(action.id, { state: 'error', result: 'Action refusée par sécurité.' });
        return;
      }
      patchAction(action.id, { state: 'running', result: undefined });
      try {
        const res = await fetch(action.path, {
          method: action.method,
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': action.id },
          body: action.body ? JSON.stringify(action.body) : undefined
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; fieldErrors?: Record<string, string>; details?: { fieldErrors?: Record<string, string[]> } };
        if (!res.ok) {
          const detail = data.fieldErrors ? Object.values(data.fieldErrors).join(' ') : data.details?.fieldErrors ? Object.entries(data.details.fieldErrors).map(([k, v]) => `${k} : ${v.join(', ')}`).join(' ; ') : '';
          throw new Error([data.error ?? `Refusé (${res.status}).`, detail].filter(Boolean).join(' '));
        }
        patchAction(action.id, { state: 'done', result: 'Enregistré' });
        setMessages((prev) => [...prev, { role: 'assistant', content: `Action confirmée par l’utilisateur et enregistrée : ${action.titre}.`, note: true }]);
        router.refresh();
      } catch (err) {
        patchAction(action.id, { state: 'error', result: (err as Error).message });
      }
    },
    [patchAction, router]
  );

  const stopListening = useCallback(() => {
    recog.current?.abort();
    recog.current = null;
    setListening(false);
    setInterim('');
    stopAudio();
    if (mode.current === 'listening') mode.current = 'idle';
  }, [stopAudio]);

  const listen = useCallback(async () => {
    if (listening) return stopListening();
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'La dictée vocale n’est pas disponible dans ce navigateur. Essayez Chrome ou Edge, ou écrivez votre question.', error: true }]);
      return;
    }
    window.speechSynthesis?.cancel();
    const r = new Ctor();
    r.lang = 'fr-FR';
    r.interimResults = true;
    r.continuous = false;
    let finalText = '';
    r.onresult = (e) => {
      let live = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else live += res[0].transcript;
      }
      setInterim(live || finalText);
    };
    r.onerror = () => undefined;
    r.onend = () => {
      recog.current = null;
      setListening(false);
      setInterim('');
      stopAudio();
      mode.current = 'idle';
      if (finalText.trim()) void send(finalText, true);
    };
    recog.current = r;
    setListening(true);
    mode.current = 'listening';
    r.start();
    // niveau du micro pour animer l'orbe (facultatif)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        level.current = Math.sqrt(sum / data.length);
        if (audio.current) audio.current.raf = requestAnimationFrame(tick);
      };
      audio.current = { stream, ctx, raf: requestAnimationFrame(tick) };
    } catch {
      /* l'orbe reste animée sans le niveau du micro */
    }
  }, [listening, send, stopAudio, stopListening]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => field.current?.focus(), 250);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (listening) stopListening();
      else setOpen(false);
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, listening, stopListening]);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    recog.current?.abort();
    stopAudio();
  }, [stopAudio]);

  const toggleVoice = () => {
    const next = !speakAloud;
    setSpeakAloud(next);
    if (!next) {
      window.speechSynthesis?.cancel();
      mode.current = 'idle';
    }
    try {
      localStorage.setItem('anima-flow:voix', next ? '1' : '0');
    } catch {
      /* stockage indisponible */
    }
  };

  const reset = () => {
    window.speechSynthesis?.cancel();
    setMessages([]);
    mode.current = 'idle';
  };

  return (
    <div className='pointer-events-none fixed end-3 bottom-3 z-40 flex flex-col items-end gap-3 sm:end-5 sm:bottom-5 print:hidden'>
      <section
        role='dialog'
        aria-label='ANIMA, assistante Aulia Flow'
        aria-hidden={!open}
        className={cn(
          'bg-card text-card-foreground border-border flex h-[min(620px,calc(100dvh-7rem))] w-[min(410px,calc(100vw-1.5rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border shadow-2xl transition-all duration-300',
          open ? 'pointer-events-auto translate-y-0 scale-100 opacity-100' : 'invisible translate-y-3 scale-95 opacity-0'
        )}
      >
        <header className='border-border from-primary/10 flex items-center gap-3 border-b bg-gradient-to-br to-transparent px-4 py-3'>
          <Orb size={44} mode={mode} level={level} />
          <div className='min-w-0 flex-1'>
            <p className='font-serif text-base leading-tight font-semibold'>ANIMA</p>
            <p className='text-muted-foreground truncate text-xs'>Intelligence d’AULIA · {organizationName}</p>
          </div>
          <button type='button' onClick={toggleVoice} title={speakAloud ? 'Ne plus lire les réponses' : 'Lire les réponses à voix haute'} aria-pressed={speakAloud} className={cn('hover:bg-muted rounded-md p-2', speakAloud ? 'text-primary' : 'text-muted-foreground')}>
            {speakAloud ? <Icons.volume className='size-4' /> : <Icons.volumeOff className='size-4' />}
          </button>
          {messages.length > 0 && (
            <button type='button' onClick={reset} title='Nouvelle conversation' className='text-muted-foreground hover:bg-muted rounded-md p-2'>
              <Icons.sparkles className='size-4' />
            </button>
          )}
          <button type='button' onClick={() => setOpen(false)} title='Fermer' className='text-muted-foreground hover:bg-muted rounded-md p-2'>
            <Icons.close className='size-4' />
          </button>
        </header>

        <div ref={list} className='flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm leading-relaxed' aria-live='polite'>
          {messages.length === 0 && (
            <div className='space-y-3'>
              <p>
                Bonjour {firstName}. Je lis les données de <strong>{organizationName}</strong> autorisées pour votre rôle, j’explique les alertes et prévisions, je vous guide dans Aulia Flow et je prépare les saisies que vous me demandez : rien n’est enregistré sans votre confirmation.
              </p>
              <div className='flex flex-wrap gap-2'>
                {chips.map((c) => (
                  <button key={c} type='button' onClick={() => void send(c)} className='border-border hover:border-primary hover:text-primary rounded-full border px-3 py-1.5 text-left text-xs transition-colors'>
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) =>
            m.note ? (
              <p key={i} className='text-muted-foreground flex items-center gap-1.5 text-xs'>
                <Icons.check className='text-primary size-3.5' /> {m.content}
              </p>
            ) : m.role === 'user' ? (
              <div key={i} className='bg-primary text-primary-foreground ms-auto max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 whitespace-pre-wrap'>
                {m.content}
              </div>
            ) : (
              <div key={i} className={cn('max-w-[95%]', m.error && 'text-destructive')}>
                <RichText text={m.content} />
                {m.actions?.map((a) => (
                  <ActionCard key={a.id} action={a} onConfirm={() => void execute(a)} onCancel={() => patchAction(a.id, { state: 'cancelled' })} />
                ))}
                {m.links && m.links.length > 0 && (
                  <div className='mt-2 flex flex-wrap gap-2'>
                    {m.links.map((l) => (
                      <Link key={l.href} href={l.href} className='bg-primary/10 text-primary hover:bg-primary/15 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium'>
                        {l.label} <Icons.arrowRight className='size-3' />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
          {busy && (
            <div className='text-muted-foreground flex items-center gap-2 text-xs'>
              <span className='bg-primary size-1.5 animate-pulse rounded-full' />
              ANIMA consulte vos données…
            </div>
          )}
          {listening && <p className='text-primary text-xs italic'>{interim || 'Je vous écoute…'}</p>}
        </div>

        <form
          className='border-border flex items-end gap-2 border-t p-3'
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <textarea
            ref={field}
            value={input}
            rows={1}
            maxLength={1500}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            placeholder='Posez une question sur votre activité…'
            className='bg-background border-input focus-visible:ring-ring max-h-32 min-h-10 flex-1 resize-none rounded-xl border px-3 py-2 text-sm outline-none focus-visible:ring-2'
          />
          <button type='button' onClick={() => void listen()} title={listening ? 'Arrêter l’écoute' : 'Parler à ANIMA'} className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl border', listening ? 'border-primary bg-primary text-primary-foreground animate-pulse' : 'border-border text-muted-foreground hover:text-primary')}>
            {listening ? <Icons.stop className='size-4' /> : <Icons.microphone className='size-4' />}
          </button>
          <button type='submit' disabled={busy || !input.trim()} title='Envoyer' className='bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-40'>
            <Icons.send className='size-4' />
          </button>
        </form>
        <p className='text-muted-foreground border-border border-t px-4 py-1.5 text-[11px]'>Rien n’est enregistré sans votre confirmation · données cloisonnées à {organizationName}</p>
      </section>

      <button
        type='button'
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Fermer ANIMA' : 'Ouvrir ANIMA'}
        title='ANIMA'
        className='pointer-events-auto -me-3 -mb-3 rounded-full transition-transform duration-500 hover:scale-[1.06] focus-visible:outline-2 focus-visible:outline-offset-2'
      >
        <Orb size={84} mode={mode} level={level} />
      </button>
    </div>
  );
}
