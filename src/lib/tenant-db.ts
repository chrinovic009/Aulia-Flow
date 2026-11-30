import { rootDb } from '@/lib/db';
import { LOCK_RULES, lockDecision, scopeArgs, TenantScopeError } from '@/lib/tenant-scope';
import { scheduleEmailDispatch } from '@/lib/notifications/email';

function createTenantClient(organizationId: string, currency?: string, siteId?: string | null, lockedUntil?: Date | null) {
  return rootDb.$extends({
    name: `organization:${organizationId}`,
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const scoped = scopeArgs(model, operation, args as Record<string, unknown> | undefined, organizationId, { currency, siteId });
          // Période comptable close : aucune écriture ni modification datée avant la clôture.
          const decision = lockDecision(model, operation, scoped, lockedUntil ?? null);
          if (decision === 'reject') throw new TenantScopeError('Période comptable clôturée : opération refusée.');
          if (decision === 'check') {
            const delegate = (rootDb as unknown as Record<string, { count: (a: unknown) => Promise<number> }>)[model.charAt(0).toLowerCase() + model.slice(1)];
            const where = (scoped as { where?: unknown })?.where ?? {};
            const locked = await delegate.count({ where: { AND: [where, { [LOCK_RULES[model].date]: { lte: lockedUntil } }] } });
            if (locked > 0) throw new TenantScopeError('Période comptable clôturée : cette opération modifierait des comptes arrêtés.');
          }
          const result = await query(scoped as typeof args);
          // Nouvelle notification : l'e-mail part peu après.
          if (model === 'AppNotification' && operation.startsWith('create')) scheduleEmailDispatch();
          return result;
        }
      }
    }
  });
}

export type TenantDb = ReturnType<typeof createTenantClient>;
/** Client d'une transaction interactive ouverte depuis un TenantDb. */
export type TenantTx = Parameters<Parameters<TenantDb['$transaction']>[0]>[0];

const cache = new Map<string, TenantDb>();
const CACHE_LIMIT = 200;

/**
 * Client Prisma limité à une entreprise : toutes ses lectures et écritures sont
 * filtrées sur `organizationId`. C'est le seul accès aux données métier.
 */
export function tenantDb(organizationId: string, currency?: string, siteId?: string | null, lockedUntil?: Date | null): TenantDb {
  const key = `${organizationId}:${currency ?? ''}:${siteId ?? ''}:${lockedUntil?.getTime() ?? ''}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const client = createTenantClient(organizationId, currency, siteId, lockedUntil);
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(key, client);
  return client;
}

