import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import type { TenantDb } from '@/lib/tenant-db';

const KEY = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Exécute une écriture au plus une fois par clé `Idempotency-Key` : une saisie
 * rejouée après une coupure réseau reçoit la réponse d'origine au lieu d'être
 * enregistrée une seconde fois. Sans clé, la requête s'exécute normalement.
 */
export async function withIdempotency(db: TenantDb, request: Request, scope: string, run: () => Promise<Response>) {
  const key = request.headers.get('Idempotency-Key');
  if (!key || !KEY.test(key)) return run();
  const prior = await db.idempotentRequest.findFirst({ where: { key } });
  if (prior) {
    if (prior.scope !== scope) return NextResponse.json({ error: 'Clé de soumission déjà utilisée pour une autre opération.' }, { status: 409 });
    return NextResponse.json(prior.response, { status: prior.status, headers: { 'Idempotent-Replay': 'true' } });
  }
  const response = await run();
  if (response.status >= 200 && response.status < 300) {
    const body = await response
      .clone()
      .json()
      .catch(() => ({ ok: true }));
    await db.idempotentRequest
      .create({ data: { key, scope, status: response.status, response: (body ?? { ok: true }) as unknown as Prisma.InputJsonValue } })
      .catch(() => undefined);
  }
  return response;
}
