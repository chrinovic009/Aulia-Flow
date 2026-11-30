import { rootDb } from '@/lib/db';

/**
 * Alertes par e-mail : chaque notification de l'application est aussi envoyée par
 * e-mail aux utilisateurs qui l'acceptent. Fournisseur HTTP configurable :
 *   EMAIL_PROVIDER=resend|brevo, EMAIL_API_KEY=…, EMAIL_FROM="Aulia Flow <alertes@votre-domaine.cd>"
 * Sans configuration, rien n'est envoyé (les notifications restent dans l'application).
 */
export function emailConfigured() {
  return Boolean(process.env.EMAIL_PROVIDER && process.env.EMAIL_API_KEY && process.env.EMAIL_FROM);
}

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function renderEmail(input: { title: string; body: string; href?: string | null; organization: string; appUrl?: string }) {
  const link = input.href && input.appUrl ? `${input.appUrl.replace(/\/$/, '')}${input.href}` : null;
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f1e8;font-family:Segoe UI,Arial,sans-serif;color:#10204a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0b2a5b;padding:18px 24px;color:#f4efe2;font-size:15px;letter-spacing:.06em"><b>AULIA FLOW</b> · ${escape(input.organization)}</td></tr>
<tr><td style="height:3px;background:linear-gradient(90deg,#0b2a5b,#c9a24a,#0b2a5b)"></td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 12px;font-size:19px">${escape(input.title)}</h1>
<p style="margin:0 0 20px;line-height:1.55;font-size:15px">${escape(input.body)}</p>
${link ? `<a href="${escape(link)}" style="display:inline-block;background:#c9a24a;color:#10204a;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:600">Ouvrir dans Aulia Flow</a>` : ''}
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #eee;font-size:12px;color:#6b7280">Vous recevez cet e-mail car les alertes par e-mail sont activées dans votre profil Aulia Flow.</td></tr>
</table></td></tr></table></body></html>`;
}

export async function sendEmail(to: string, subject: string, html: string) {
  const provider = process.env.EMAIL_PROVIDER;
  const key = process.env.EMAIL_API_KEY!;
  const from = process.env.EMAIL_FROM!;
  if (provider === 'resend') {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html })
    });
    if (!response.ok) throw new Error(`Resend ${response.status}`);
    return;
  }
  if (provider === 'brevo') {
    const match = /^(.*)<(.+)>$/.exec(from.trim());
    const sender = match ? { name: match[1].trim().replace(/^"|"$/g, ''), email: match[2].trim() } : { email: from.trim() };
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender, to: [{ email: to }], subject, htmlContent: html })
    });
    if (!response.ok) throw new Error(`Brevo ${response.status}`);
    return;
  }
  throw new Error(`Fournisseur d'e-mail inconnu : ${provider}`);
}

let running: Promise<{ sent: number; failed: number }> | null = null;

/** Envoie les notifications récentes pas encore envoyées (une seule exécution à la fois). */
export function dispatchPendingEmails() {
  if (!emailConfigured()) return Promise.resolve({ sent: 0, failed: 0 });
  if (!running) running = doDispatch().finally(() => (running = null));
  return running;
}

async function doDispatch() {
  const pending = await rootDb.appNotification.findMany({
    where: { emailedAt: null, createdAt: { gte: new Date(Date.now() - 2 * 86_400_000) }, user: { emailAlerts: true, active: true } },
    include: { user: { select: { email: true } }, organization: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
    take: 200
  });
  let sent = 0;
  let failed = 0;
  for (const n of pending) {
    try {
      await sendEmail(n.user.email, `${n.title} · ${n.organization.name}`, renderEmail({ title: n.title, body: n.body, href: n.href, organization: n.organization.name, appUrl: process.env.NEXT_PUBLIC_APP_URL }));
      await rootDb.appNotification.update({ where: { id: n.id }, data: { emailedAt: new Date() } });
      sent += 1;
    } catch {
      failed += 1;
    }
  }
  return { sent, failed };
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Planifie un envoi peu après une nouvelle notification (après validation de la transaction). */
export function scheduleEmailDispatch() {
  if (!emailConfigured() || timer) return;
  timer = setTimeout(() => {
    timer = null;
    void dispatchPendingEmails().catch(() => undefined);
  }, 3000);
}
