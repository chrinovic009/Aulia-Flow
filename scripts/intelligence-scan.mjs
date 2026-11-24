// Déclenche l'analyse planifiée d'Aulia Flow (toutes les entreprises actives).
// Usage : INTELLIGENCE_CRON_SECRET=... NEXT_PUBLIC_APP_URL=https://... npm run intelligence:scan
import { config } from 'dotenv';
config({ path: '.env.local' });
config();

const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
const secret = process.env.INTELLIGENCE_CRON_SECRET;
if (!secret) {
  console.error('INTELLIGENCE_CRON_SECRET doit être défini.');
  process.exit(1);
}
const response = await fetch(new URL('/api/intelligence/scan', base), { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error(`Échec (${response.status}) :`, body.error ?? body);
  process.exit(1);
}
for (const row of body.results ?? []) console.log(`${row.organization} : ${row.insights} alerte(s), ${row.notifications} notification(s)${row.error ? ` — erreur : ${row.error}` : ''}`);
