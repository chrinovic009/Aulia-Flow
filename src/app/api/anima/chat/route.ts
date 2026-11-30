import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { askAnima } from '@/lib/anima/agent';
import { llmConfigured } from '@/lib/anima/llm';
import { ANIMA_ROLES, animaEnabled, type AnimaRole } from '@/lib/anima/scope';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Limite d'usage par compte (protège le quota du moteur de langage).
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 30;
const usage = new Map<string, number[]>();
function allow(userId: string) {
  const now = Date.now();
  const recent = (usage.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return false;
  recent.push(now);
  usage.set(userId, recent);
  if (usage.size > 5000) usage.delete(usage.keys().next().value as string);
  return true;
}

export async function POST(request: Request) {
  const access = await authorizeApi(ANIMA_ROLES, { anyModule: ['anima'] });
  if ('response' in access) return access.response;
  const { user, organization, db } = access;
  if (!animaEnabled(user.role, organization.modules)) return NextResponse.json({ error: 'ANIMA n’est pas activée pour votre entreprise.' }, { status: 403 });
  if (!llmConfigured()) return NextResponse.json({ error: 'ANIMA n’est pas encore configurée sur ce serveur.' }, { status: 503 });
  if (!allow(user.id)) return NextResponse.json({ error: 'Beaucoup de questions en peu de temps : réessayez dans quelques minutes.' }, { status: 429 });

  const body = (await request.json().catch(() => null)) as { message?: unknown; history?: unknown; voice?: unknown } | null;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) return NextResponse.json({ error: 'Question vide.' }, { status: 400 });
  if (message.length > 1500) return NextResponse.json({ error: 'Question trop longue (1 500 caractères au plus).' }, { status: 400 });

  try {
    const answer = await askAnima(
      { db, organization, role: user.role as AnimaRole, userId: user.id, now: new Date() },
      { message, history: body?.history, voice: body?.voice === true, userName: user.fullName }
    );
    return NextResponse.json(answer, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[ANIMA Flow]', String((err as Error)?.message ?? err).slice(0, 300));
    return NextResponse.json({ error: 'ANIMA ne parvient pas à répondre pour le moment. Réessayez dans un instant.' }, { status: 503 });
  }
}
