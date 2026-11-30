import { rootDb } from '@/lib/db';
import { scopeArgs } from '@/lib/tenant-scope';

function createTenantClient(organizationId: string, currency?: string, siteId?: string | null) {
  return rootDb.$extends({
    name: `organization:${organizationId}`,
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const scoped = scopeArgs(model, operation, args as Record<string, unknown> | undefined, organizationId, { currency, siteId });
          return query(scoped as typeof args);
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
export function tenantDb(organizationId: string, currency?: string, siteId?: string | null): TenantDb {
  const key = `${organizationId}:${currency ?? ''}:${siteId ?? ''}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const client = createTenantClient(organizationId, currency, siteId);
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(key, client);
  return client;
}

