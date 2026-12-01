import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaConfigVersion?: string };

const CLIENT_CONFIG_VERSION = 'aulia-pg-pool-20261024-v4';
const requiredDelegates = ['productionTarget', 'fleetVehicle', 'depotTransfer', 'campaign'] as const;
const requiredModelFields = {
  Material: ['category'],
  ProductionLot: ['productionCostBase', 'unitCostBase'],
  ShipmentItem: ['costBase'],
  StockMovement: ['unitCostBase'],
  Preorder: ['recipientName', 'recipientAddress', 'recipientPhone']
} as const;
type RuntimeModelMetadata = { _runtimeDataModel?: { models?: Record<string, { fields?: { name: string }[] }> } };

function hasCurrentSchema(client: PrismaClient | undefined): client is PrismaClient {
  if (!client || !requiredDelegates.every((delegate) => delegate in client)) return false;
  const models = (client as PrismaClient & RuntimeModelMetadata)._runtimeDataModel?.models;
  return Object.entries(requiredModelFields).every(([modelName, expectedFields]) => {
    const fields = models?.[modelName]?.fields;
    return expectedFields.every((fieldName) => fields?.some((field) => field.name === fieldName));
  });
}

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL doit être configurée pour accéder à PostgreSQL.');
  const adapter = new PrismaPg({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX) || 20,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
    maxLifetimeSeconds: 300,
    keepAlive: true
  });
  return new PrismaClient({ adapter });
}

export function isTransientConnectionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as { code?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown } };
  const code = String(value.code ?? value.cause?.code ?? '');
  const message = `${String(value.message ?? '')} ${String(value.cause?.message ?? '')}`.toLowerCase();
  return ['P1001', 'P1002', 'P1017', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', '57P01', '57P03', '08006', '08003'].includes(code) ||
    message.includes('server has closed the connection') ||
    message.includes('connection terminated unexpectedly') ||
    message.includes('connection reset') ||
    message.includes('timeout exceeded when trying to connect') ||
    message.includes('connection timed out') ||
    message.includes('connect etimedout') ||
    message.includes('connect econnrefused') ||
    message.includes('database system is starting up');
}

/** Retries once after a transient PostgreSQL restart or connection timeout. */
async function withDatabaseConnectionRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!isTransientConnectionError(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 750));
    return operation();
  }
}

/** Retries idempotent reads once after PostgreSQL drops/restarts a connection. */
export function withDatabaseReadRetry<T>(read: () => Promise<T>): Promise<T> {
  return withDatabaseConnectionRetry(read);
}

/** Use only for writes protected by a stable idempotency key. */
export { withDatabaseConnectionRetry };

// Prisma generation can happen while Next.js is running. In development, HMR
// may otherwise reuse a global client created from the previous schema.
/**
 * Client sans cloisonnement. Réservé à l'authentification et à la plateforme
 * AULIA ; tout le reste passe par `tenantDb(organizationId)` (src/lib/tenant-db.ts).
 */
export const rootDb = globalForPrisma.prismaConfigVersion === CLIENT_CONFIG_VERSION && hasCurrentSchema(globalForPrisma.prisma)
  ? globalForPrisma.prisma
  : createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = rootDb;
  globalForPrisma.prismaConfigVersion = CLIENT_CONFIG_VERSION;
}
