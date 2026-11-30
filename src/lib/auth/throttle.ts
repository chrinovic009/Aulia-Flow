import { rootDb } from '@/lib/db';
import { afterFailure, THROTTLE, throttleDecision } from './throttle-rules';

export { THROTTLE };

/**
 * Limitation des tentatives de connexion : après trop d'échecs dans la fenêtre,
 * l'identifiant (ou l'adresse IP) est bloqué un moment. Stocké en base pour
 * fonctionner avec plusieurs instances du serveur.
 */
export function clientIp(request: Request) {
  return (request.headers.get('x-forwarded-for')?.split(',')[0] ?? request.headers.get('x-real-ip') ?? 'local').trim().slice(0, 64);
}

const keys = (username: string, ip: string) => [
  { key: `account:${username.toLowerCase()}`, max: THROTTLE.maxPerAccount },
  { key: `ip:${ip}`, max: THROTTLE.maxPerIp }
];

/** null si la tentative est permise, sinon le délai d'attente en minutes. */
export async function checkThrottle(username: string, ip: string): Promise<number | null> {
  const now = new Date();
  const rows = await rootDb.authThrottle.findMany({ where: { key: { in: keys(username, ip).map((k) => k.key) } } });
  for (const row of rows) {
    const decision = throttleDecision(row, now);
    if (!decision.allowed) return Math.ceil(decision.retryAfterMs / 60_000);
  }
  return null;
}

export async function recordFailure(username: string, ip: string) {
  const now = new Date();
  for (const { key, max } of keys(username, ip)) {
    const row = await rootDb.authThrottle.findUnique({ where: { key } });
    const next = afterFailure(row, now, max);
    await rootDb.authThrottle.upsert({ where: { key }, create: { key, ...next }, update: next });
  }
}

export async function clearThrottle(username: string) {
  await rootDb.authThrottle.deleteMany({ where: { key: `account:${username.toLowerCase()}` } });
}
