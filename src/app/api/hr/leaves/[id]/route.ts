import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';

type RouteContext = { params: Promise<{ id: string }> };
const schema = z.object({ decision: z.enum(['APPROVED', 'REJECTED']) });

/** Décision sur une demande de congé ; un congé accordé est reporté au pointage. */
export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG', 'MANAGER'], { action: 'hr.leaves', anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Décision invalide.' }, { status: 400 });
  const leave = await access.db.leaveRequest.findUnique({ where: { id } });
  if (!leave) return NextResponse.json({ error: 'Demande introuvable.' }, { status: 404 });
  // Rejeu de la même décision (saisie hors ligne) : rien à refaire.
  if (leave.status === parsed.data.decision) return NextResponse.json({ ok: true, replayed: true });
  if (leave.status !== 'PENDING') return NextResponse.json({ error: 'Cette demande a déjà été traitée.' }, { status: 409 });
  await access.db.$transaction(async (tx) => {
    await tx.leaveRequest.update({ where: { id }, data: { status: parsed.data.decision, decidedById: access.user.id, decidedAt: new Date() } });
    if (parsed.data.decision === 'APPROVED') {
      for (const cursor = new Date(leave.startDate); cursor <= leave.endDate; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
        if (cursor.getUTCDay() === 0) continue;
        const date = new Date(cursor);
        const existing = await tx.timeRecord.findFirst({ where: { employeeId: leave.employeeId, date }, select: { id: true } });
        const data = { status: 'LEAVE' as const, note: leave.kind, recordedById: access.user.id };
        if (existing) await tx.timeRecord.update({ where: { id: existing.id }, data });
        else await tx.timeRecord.create({ data: { ...data, employeeId: leave.employeeId, date } });
      }
    }
  });
  return NextResponse.json({ ok: true });
}
