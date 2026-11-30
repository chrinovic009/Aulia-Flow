import { NextResponse } from 'next/server';
import { z } from 'zod';
import { APP_ROLES, authorizeApi } from '@/lib/auth/app-access';
import { LOCALE_COOKIE } from '@/lib/i18n/config';

const schema = z.object({ emailAlerts: z.boolean().optional(), locale: z.enum(['fr', 'en']).optional() });

/** Préférences personnelles : alertes par e-mail et langue de l'interface. */
export async function PATCH(request: Request) {
  const access = await authorizeApi(APP_ROLES);
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Préférences invalides.' }, { status: 400 });
  await access.db.appUser.update({ where: { id: access.user.id }, data: parsed.data });
  const response = NextResponse.json({ ok: true });
  if (parsed.data.locale) response.cookies.set(LOCALE_COOKIE, parsed.data.locale, { path: '/', maxAge: 365 * 86400, sameSite: 'lax' });
  return response;
}
