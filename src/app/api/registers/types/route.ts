import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { canViewRegister, registerTypeSchema, TENANT_ROLES, uniqueRegisterSlug } from '@/lib/registers/access';
import { REGISTER_TEMPLATES } from '@/lib/registers/templates';

/** Registres visibles par l'utilisateur connecté (le DG voit aussi les archivés). */
export async function GET() {
  const access = await authorizeApi(TENANT_ROLES, { anyModule: ['registers'] });
  if ('response' in access) return access.response;
  const types = await access.db.recordType.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { entries: true } } }
  });
  return NextResponse.json({ types: types.filter((type) => canViewRegister(access.user.role, type)) });
}

const createSchema = z.union([z.object({ templateKey: z.string().min(1) }).strict(), registerTypeSchema]);

/** Création d'un registre par le DG, à partir de zéro ou d'un modèle. */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG'], { anyModule: ['registers'], strictRole: true });
  if ('response' in access) return access.response;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Registre invalide.', details: z.flattenError(parsed.error) }, { status: 400 });

  let input;
  if ('templateKey' in parsed.data) {
    const template = REGISTER_TEMPLATES.find((item) => item.key === (parsed.data as { templateKey: string }).templateKey);
    if (!template) return NextResponse.json({ error: 'Modèle introuvable.' }, { status: 404 });
    input = { name: template.name, description: template.description, icon: template.icon, fields: template.fields, viewRoles: [], editRoles: [] };
  } else input = parsed.data;

  const taken = (await access.db.recordType.findMany({ select: { slug: true } })).map((row) => row.slug);
  const type = await access.db.recordType.create({
    data: {
      slug: uniqueRegisterSlug(input.name, taken),
      name: input.name,
      description: input.description || null,
      icon: input.icon || 'forms',
      fields: input.fields as unknown as Prisma.InputJsonValue,
      viewRoles: input.viewRoles,
      editRoles: input.editRoles,
      createdById: access.user.id
    }
  });
  await access.db.auditLog.create({
    data: { actorId: access.user.id, action: 'REGISTER_CREATED', entity: 'RecordType', entityId: type.id, afterData: { name: type.name, slug: type.slug } }
  });
  return NextResponse.json({ type }, { status: 201 });
}
