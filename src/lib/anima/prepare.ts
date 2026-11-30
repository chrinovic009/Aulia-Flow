/**
 * ANIMA dans Aulia Flow — recherche dans la base et préparation des actions.
 * Tout passe par le client cloisonné de l'entreprise ; rien n'est écrit ici.
 */
import { randomUUID } from 'node:crypto';
import { formatMoney, type ModuleKey } from '@/lib/organization/catalog';
import { canEditRegister, canViewRegister, readFields } from '@/lib/registers/access';
import { validateEntry, type FieldDefinition } from '@/lib/registers/fields';
import { ACTIONS, actionsFor, coerce, display, type ActionDef, type ActionName, type RefKind } from './actions';
import type { AnimaContext } from './tools';

export type Proposal = {
  id: string;
  /** action d'Aulia Flow, ou simple navigation */
  action: ActionName | 'ouvrir_page';
  titre: string;
  danger: boolean;
  lignes: { label: string; valeur: string }[];
  method: ActionDef['method'] | 'GET';
  path: string;
  body?: Record<string, unknown>;
  page?: string;
};

type Num = { toNumber(): number } | number | null | undefined;
const num = (value: Num) => (value === null || value === undefined ? 0 : typeof value === 'number' ? value : value.toNumber());
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const TZ = process.env.ANIMA_TZ_OFFSET ?? '+02:00';
const has = (ctx: AnimaContext, ...keys: ModuleKey[]) => keys.some((k) => ctx.organization.modules.includes(k));

/* ------------------------------------------------------------ références */

type Candidate = { id: string; label: string; keys: string[] };

async function candidates(ctx: AnimaContext, kind: RefKind): Promise<Candidate[]> {
  const { db } = ctx;
  switch (kind) {
    case 'product':
      return (await db.product.findMany({ where: { active: true }, select: { id: true, name: true, format: true }, take: 500 })).map((p) => ({ id: p.id, label: `${p.name}${p.format ? ` (${p.format})` : ''}`, keys: [p.name, `${p.name} ${p.format}`] }));
    case 'material':
      return (await db.material.findMany({ where: { active: true }, select: { id: true, name: true, unit: true }, take: 500 })).map((m) => ({ id: m.id, label: `${m.name} (${m.unit})`, keys: [m.name] }));
    case 'customer':
      return (await db.customer.findMany({ where: { active: true }, select: { id: true, name: true, zone: true }, take: 2000 })).map((c) => ({ id: c.id, label: `${c.name}${c.zone ? ` — ${c.zone}` : ''}`, keys: [c.name] }));
    case 'supplier':
      return (await db.supplier.findMany({ select: { id: true, name: true }, take: 1000 })).map((s) => ({ id: s.id, label: s.name, keys: [s.name] }));
    case 'shipment':
      return (
        await db.shipment.findMany({
          where: { status: { in: ['DRAFT', 'PENDING_FINANCE', 'AUTHORIZED', 'LOADING'] } },
          select: { id: true, slipCode: true, status: true, customer: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 300
        })
      ).map((s) => ({ id: s.id, label: `${s.slipCode} — ${s.customer.name}`, keys: [s.slipCode, s.customer.name] }));
    case 'invoice':
      return (
        await db.invoice.findMany({ select: { id: true, invoiceNo: true, subtotal: true, paidAmount: true, customer: { select: { name: true } } }, orderBy: { issuedAt: 'desc' }, take: 500 })
      )
        .filter((i) => num(i.subtotal) > num(i.paidAmount))
        .map((i) => ({ id: i.id, label: `${i.invoiceNo} — ${i.customer.name} (reste ${formatMoney(num(i.subtotal) - num(i.paidAmount), ctx.organization.currency)})`, keys: [i.invoiceNo] }));
    case 'supplyRequest':
      return (
        await db.supplyRequest.findMany({ where: { status: 'PENDING' }, select: { id: true, quantity: true, requestedAt: true, material: { select: { name: true, unit: true } } }, orderBy: { requestedAt: 'desc' }, take: 100 })
      ).map((r) => ({ id: r.id, label: `${r.material.name} — ${num(r.quantity)} ${r.material.unit}`, keys: [r.material.name] }));
    case 'notification':
      return (
        await db.appNotification.findMany({ where: { userId: ctx.userId, readAt: null }, select: { id: true, title: true }, orderBy: { createdAt: 'desc' }, take: 100 })
      ).map((n) => ({ id: n.id, label: n.title, keys: [n.title] }));
  }
}

/** Retrouve un objet par son nom : exact, puis contenu ; plusieurs candidats → à préciser. */
export function pick(list: Candidate[], query: string): { id: string; label: string } | { ambigu: string[] } | null {
  const q = norm(query);
  if (!q) return null;
  const byId = list.find((c) => c.id === query);
  if (byId) return byId;
  const exact = list.filter((c) => c.keys.some((k) => norm(k) === q));
  if (exact.length === 1) return exact[0];
  const partial = exact.length ? exact : list.filter((c) => c.keys.some((k) => norm(k).includes(q)) || norm(c.label).includes(q));
  if (partial.length === 1) return partial[0];
  if (partial.length > 1) return { ambigu: partial.slice(0, 8).map((c) => c.label) };
  return null;
}

/* ------------------------------------------------------------ registres */

async function registers(ctx: AnimaContext, edit: boolean) {
  if (!has(ctx, 'registers')) return [];
  const types = await ctx.db.recordType.findMany({ where: { active: true }, select: { id: true, slug: true, name: true, fields: true, viewRoles: true, editRoles: true }, orderBy: { name: 'asc' } });
  return types.filter((t) => (edit ? canEditRegister(ctx.role, t) : canViewRegister(ctx.role, t)));
}

function fieldValues(fields: FieldDefinition[], raw: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const f = fields.find((x) => x.key === k || norm(x.label) === norm(k));
    if (f) data[f.key] = v;
  }
  return data;
}

/* ------------------------------------------------------------ lecture */

const SEARCH: Record<string, { roles: string[]; modules: ModuleKey[] }> = {
  produits: { roles: ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'], modules: [] },
  intrants: { roles: ['DG', 'MANAGER', 'LOGISTICS', 'PRODUCTION', 'DEPOT'], modules: ['inventory', 'production'] },
  clients: { roles: ['DG', 'MANAGER', 'FINANCE', 'MARKETING', 'DEPOT'], modules: ['sales'] },
  fournisseurs: { roles: ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS'], modules: ['purchasing'] },
  bons_de_sortie: { roles: ['DG', 'MANAGER', 'FINANCE', 'MARKETING', 'LOGISTICS', 'DEPOT'], modules: ['sales'] },
  factures: { roles: ['DG', 'MANAGER', 'FINANCE', 'MARKETING'], modules: ['finance', 'sales'] },
  demandes_intrants: { roles: ['DG', 'MANAGER', 'PRODUCTION', 'DEPOT'], modules: ['production'] },
  notifications: { roles: ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'], modules: [] },
  registres: { roles: ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'], modules: ['registers'] }
};
export const SEARCH_KINDS = Object.keys(SEARCH);

export function searchAllowed(role: string, modules: readonly ModuleKey[], kind: string) {
  const rule = SEARCH[kind];
  return !!rule && rule.roles.includes(role) && (!rule.modules.length || rule.modules.some((m) => modules.includes(m)));
}

export async function search(ctx: AnimaContext, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const kind = String(args.quoi ?? '');
  if (!searchAllowed(ctx.role, ctx.organization.modules, kind)) return { ok: false, erreur: 'Ces informations ne font pas partie de votre espace.' };
  const text = typeof args.texte === 'string' ? args.texte : '';
  const m = (n: number) => formatMoney(n, ctx.organization.currency);
  const filter = <T extends { label: string }>(list: T[]) => (text ? list.filter((x) => norm(x.label).includes(norm(text))) : list).slice(0, 20);
  const { db } = ctx;
  switch (kind) {
    case 'produits':
      return { resultats: filter((await db.product.findMany({ select: { name: true, format: true, unit: true, minimumStock: true, active: true }, take: 500 })).map((p) => ({ label: p.name, format: p.format, unite: p.unit, seuil: p.minimumStock, archive: !p.active || undefined }))) };
    case 'intrants':
      return { resultats: filter((await db.material.findMany({ select: { name: true, category: true, unit: true, minimumStock: true, active: true }, take: 500 })).map((x) => ({ label: x.name, categorie: x.category, unite: x.unit, seuil: num(x.minimumStock), archive: !x.active || undefined }))) };
    case 'clients':
      return { resultats: filter((await db.customer.findMany({ where: { active: true }, select: { name: true, category: true, zone: true, creditLimit: true }, take: 2000 })).map((c) => ({ label: c.name, categorie: c.category, zone: c.zone, plafond_credit: m(num(c.creditLimit)) }))) };
    case 'fournisseurs':
      return { resultats: filter((await db.supplier.findMany({ select: { name: true, category: true, active: true }, take: 1000 })).map((s) => ({ label: s.name, categorie: s.category, actif: s.active }))) };
    case 'bons_de_sortie': {
      const STATUS: Record<string, string> = { DRAFT: 'brouillon', PENDING_FINANCE: 'attente Finance', AUTHORIZED: 'autorisé', LOADING: 'chargement', DELIVERED: 'livré', REJECTED: 'refusé', CANCELLED: 'annulé' };
      const list = await db.shipment.findMany({
        select: { slipCode: true, status: true, creditSale: true, createdAt: true, customer: { select: { name: true } }, items: { select: { orderedQty: true, loadedQty: true, product: { select: { name: true } } } } },
        orderBy: { createdAt: 'desc' },
        take: 200
      });
      return { resultats: filter(list.map((s) => ({ label: `${s.slipCode} ${s.customer.name}`, bon: s.slipCode, client: s.customer.name, statut: STATUS[s.status] ?? s.status, credit: s.creditSale || undefined, cree_le: s.createdAt.toISOString().slice(0, 10), lignes: s.items.map((i) => `${i.product.name} : ${i.orderedQty} commandés, ${i.loadedQty} chargés`) }))) };
    }
    case 'factures': {
      const list = await db.invoice.findMany({ select: { invoiceNo: true, subtotal: true, paidAmount: true, dueAt: true, issuedAt: true, customer: { select: { name: true } } }, orderBy: { issuedAt: 'desc' }, take: 300 });
      return { resultats: filter(list.map((i) => ({ label: `${i.invoiceNo} ${i.customer.name}`, facture: i.invoiceNo, client: i.customer.name, montant: m(num(i.subtotal)), paye: m(num(i.paidAmount)), reste: m(Math.max(0, num(i.subtotal) - num(i.paidAmount))), emise_le: i.issuedAt.toISOString().slice(0, 10), echeance: i.dueAt?.toISOString().slice(0, 10) }))) };
    }
    case 'demandes_intrants': {
      const list = await db.supplyRequest.findMany({ select: { status: true, quantity: true, requestedAt: true, note: true, material: { select: { name: true, unit: true } } }, orderBy: { requestedAt: 'desc' }, take: 100 });
      return { resultats: filter(list.map((r) => ({ label: r.material.name, quantite: `${num(r.quantity)} ${r.material.unit}`, statut: r.status === 'PENDING' ? 'en attente' : r.status === 'FULFILLED' ? 'servie' : r.status.toLowerCase(), demandee_le: r.requestedAt.toISOString().slice(0, 10), note: r.note ?? undefined }))) };
    }
    case 'notifications': {
      const list = await db.appNotification.findMany({ where: { userId: ctx.userId }, select: { title: true, body: true, readAt: true, createdAt: true, href: true }, orderBy: { createdAt: 'desc' }, take: 50 });
      return { resultats: filter(list.map((n) => ({ label: n.title, detail: n.body.slice(0, 300), lue: !!n.readAt, le: n.createdAt.toISOString().slice(0, 10), page: n.href ?? undefined }))) };
    }
    case 'registres': {
      const types = await registers(ctx, false);
      const name = typeof args.registre === 'string' ? args.registre : '';
      if (!name) return { registres: types.map((t) => ({ nom: t.name, modifiable: canEditRegister(ctx.role, t), champs: readFields(t.fields).map((f) => ({ cle: f.key, libelle: f.label, type: f.type, obligatoire: !!f.required, choix: f.options })) })) };
      const type = pick(types.map((t) => ({ id: t.id, label: t.name, keys: [t.name, t.slug] })), name);
      if (!type) return { ok: false, erreur: `Registre « ${name} » introuvable.`, registres: types.map((t) => t.name) };
      if ('ambigu' in type) return { ok: false, a_preciser: type.ambigu };
      const t = types.find((x) => x.id === type.id)!;
      const entries = await db.recordEntry.findMany({ where: { typeId: t.id, ...(text ? { title: { contains: text, mode: 'insensitive' as const } } : {}) }, orderBy: { createdAt: 'desc' }, take: 20, select: { title: true, data: true, createdAt: true } });
      return { registre: t.name, champs: readFields(t.fields).map((f) => f.label), fiches: entries.map((e) => ({ titre: e.title, donnees: e.data, creee_le: e.createdAt.toISOString().slice(0, 10) })) };
    }
  }
  return { ok: false };
}

/* ------------------------------------------------------------ actions */

function allowed(ctx: AnimaContext, name: string): name is ActionName {
  return actionsFor(ctx.role, ctx.organization.modules).includes(name as ActionName);
}

/** Champs d'une action, avec les choix possibles pour les références. */
export async function describe(ctx: AnimaContext, name: string): Promise<Record<string, unknown>> {
  if (!allowed(ctx, name)) return { ok: false, erreur: 'Cette action ne fait pas partie de votre rôle.' };
  const def: ActionDef = ACTIONS[name];
  if (name === 'ajouter_fiche' || name === 'modifier_fiche' || name === 'supprimer_fiche') {
    const types = await registers(ctx, true);
    return { action: def.label, registres_modifiables: types.map((t) => ({ nom: t.name, champs: readFields(t.fields).map((f) => ({ cle: f.key, libelle: f.label, type: f.type, obligatoire: !!f.required, choix: f.options })) })), usage: 'proposer_action avec registre, cible (titre de la fiche, sauf ajout) et valeurs {cle: valeur}.' };
  }
  const refs = await Promise.all(def.fields.map(async (f) => (['product', 'material', 'customer', 'supplier', 'shipment', 'invoice', 'supplyRequest', 'notification'].includes(f.kind) ? (await candidates(ctx, f.kind as RefKind)).slice(0, 30).map((c) => c.label) : undefined)));
  const target = def.target && def.target !== 'registerEntry' ? (await candidates(ctx, def.target)).slice(0, 30).map((c) => c.label) : undefined;
  return {
    action: def.label,
    cible: def.target ? { type: def.target, choix: target } : undefined,
    champs: def.fields.map((f, i) => ({ cle: f.key, libelle: f.label, type: f.kind, obligatoire: !!f.required, choix: f.options ? Object.values(f.options) : refs[i], aide: f.help })),
    aujourd_hui: new Date(ctx.now.getTime() + 2 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')
  };
}

type Prepared = { ok: true; proposition: Proposal } | { ok: false; [k: string]: unknown };

export async function prepare(ctx: AnimaContext, args: Record<string, unknown>, restore: (v: unknown) => unknown): Promise<Prepared> {
  const name = String(args.action ?? '');
  if (!allowed(ctx, name)) return { ok: false, erreur: 'Cette action ne fait pas partie de votre rôle : seul le rôle concerné peut la faire dans Aulia Flow.' };
  const def: ActionDef = ACTIONS[name];
  const valeurs = (restore(args.valeurs && typeof args.valeurs === 'object' ? args.valeurs : {}) ?? {}) as Record<string, unknown>;
  const cible = typeof args.cible === 'string' ? (restore(args.cible) as string) : '';
  const lignes: Proposal['lignes'] = [];
  const proposal = (path: string, body?: Record<string, unknown>): Prepared => ({
    ok: true,
    proposition: { id: randomUUID(), action: name, titre: def.label, danger: def.kind === 'supprimer', lignes, method: def.method, path, body, page: def.page }
  });

  // registres sur mesure
  if (name === 'ajouter_fiche' || name === 'modifier_fiche' || name === 'supprimer_fiche') {
    const types = await registers(ctx, true);
    const t0 = pick(types.map((t) => ({ id: t.id, label: t.name, keys: [t.name, t.slug] })), String(args.registre ?? ''));
    if (!t0) return { ok: false, erreur: 'Registre introuvable ou non modifiable par votre rôle.', registres_modifiables: types.map((t) => t.name) };
    if ('ambigu' in t0) return { ok: false, a_preciser: t0.ambigu };
    const type = types.find((t) => t.id === t0.id)!;
    const fields = readFields(type.fields);
    lignes.push({ label: 'Registre', valeur: type.name });
    if (name === 'ajouter_fiche') {
      const check = validateEntry(fields, fieldValues(fields, valeurs));
      if (!check.success) return { ok: false, a_completer: check.errors };
      for (const f of fields) if (check.data[f.key] !== undefined) lignes.push({ label: f.label, valeur: String(check.data[f.key]) });
      return proposal(`/api/registers/${type.id}/entries`, { data: check.data, clientId: randomUUID().replace(/-/g, '') });
    }
    const entries = await ctx.db.recordEntry.findMany({ where: { typeId: type.id }, select: { id: true, title: true, data: true }, orderBy: { createdAt: 'desc' }, take: 2000 });
    const e0 = pick(entries.map((e) => ({ id: e.id, label: e.title, keys: [e.title] })), cible);
    if (!e0) return { ok: false, erreur: `Fiche « ${cible} » introuvable dans ${type.name}.` };
    if ('ambigu' in e0) return { ok: false, a_preciser: e0.ambigu };
    const entry = entries.find((e) => e.id === e0.id)!;
    lignes.push({ label: 'Fiche', valeur: entry.title });
    if (name === 'supprimer_fiche') return proposal(`/api/registers/entries/${entry.id}`);
    const changes = fieldValues(fields, valeurs);
    if (!Object.keys(changes).length) return { ok: false, erreur: 'Aucun champ à modifier.', champs: fields.map((f) => f.label) };
    const check = validateEntry(fields, { ...(entry.data as Record<string, unknown>), ...changes });
    if (!check.success) return { ok: false, a_completer: check.errors };
    for (const f of fields) if (f.key in changes) lignes.push({ label: f.label, valeur: `${String((entry.data as Record<string, unknown>)[f.key] ?? '—')} → ${String(check.data[f.key] ?? '—')}` });
    return proposal(`/api/registers/entries/${entry.id}`, { data: check.data });
  }

  // cible (modification, archivage, décision)
  let path = def.path;
  let targetLabel = '';
  let targetId = '';
  if (def.target && def.target !== 'registerEntry') {
    const found = pick(await candidates(ctx, def.target), cible);
    if (!found) return { ok: false, erreur: `Je ne trouve pas « ${cible || '?'} ». Précisez le nom exact.` };
    if ('ambigu' in found) return { ok: false, a_preciser: found.ambigu };
    targetId = found.id;
    targetLabel = found.label;
    path = path.replace('{id}', found.id);
    lignes.push({ label: 'Concerne', valeur: found.label });
  }

  // champs
  const body: Record<string, unknown> = {};
  const missing: string[] = [];
  const invalid: string[] = [];
  const ambiguous: Record<string, string[]> = {};
  for (const f of def.fields) {
    const raw = valeurs[f.key] ?? valeurs[f.label] ?? Object.entries(valeurs).find(([k]) => norm(k) === norm(f.label))?.[1];
    const value = coerce(f.kind, raw, f.options, TZ);
    if (value === undefined) {
      if (f.required) missing.push(f.label);
      continue;
    }
    if (value === null) {
      invalid.push(f.label);
      continue;
    }
    if (['product', 'material', 'customer', 'supplier', 'shipment', 'invoice', 'supplyRequest', 'notification'].includes(f.kind)) {
      const found = pick(await candidates(ctx, f.kind as RefKind), String(value));
      if (!found) {
        invalid.push(`${f.label} (« ${String(value)} » introuvable)`);
        continue;
      }
      if ('ambigu' in found) {
        ambiguous[f.label] = found.ambigu;
        continue;
      }
      body[f.key] = found.id;
      lignes.push({ label: f.label, valeur: found.label });
      continue;
    }
    body[f.key] = value;
    lignes.push({ label: f.label, valeur: display(f.kind, value, f.options) });
  }
  if (missing.length || invalid.length || Object.keys(ambiguous).length) {
    return { ok: false, manquants: missing.length ? missing : undefined, invalides: invalid.length ? invalid : undefined, a_preciser: Object.keys(ambiguous).length ? ambiguous : undefined };
  }

  // règles particulières des formulaires d'Aulia Flow
  if (name === 'inventaire') {
    if (!!body.productId === !!body.materialId) return { ok: false, erreur: 'Indiquez soit un produit fini, soit un intrant (un seul).' };
    body.kind = body.productId ? 'FINISHED_PRODUCT' : 'RAW_MATERIAL';
  }
  if (name === 'modifier_intrant') {
    const current = await ctx.db.material.findUnique({ where: { id: targetId }, select: { name: true, category: true, unit: true, minimumStock: true, active: true } });
    if (!current) return { ok: false, erreur: 'Intrant introuvable.' };
    Object.assign(body, { name: current.name, category: current.category, unit: current.unit, minimumStock: num(current.minimumStock), ...body });
  }
  if (name === 'encaisser' && body.invoiceId === undefined) delete body.invoiceId;
  if (def.kind === 'modifier' && def.fields.length && !lignes.some((l) => l.label !== 'Concerne')) return { ok: false, erreur: `Que faut-il modifier pour ${targetLabel} ?`, champs: def.fields.map((f) => f.label) };
  if (name === 'decision_finance' && body.decision === 'SCHEDULE' && !body.scheduledFor) return { ok: false, manquants: ['Programmé pour'] };
  return proposal(path, def.method === 'DELETE' || (def.method === 'PATCH' && !def.fields.length) ? undefined : body);
}
