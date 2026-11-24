import { randomBytes, scryptSync } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const url = process.env.DATABASE_URL;
if (!url || !new URL(url).pathname.includes('aulia_role_validation_')) {
  throw new Error('This validation script only runs against an isolated role-validation database.');
}

// Les données de validation appartiennent à une entreprise dédiée. Chaque connexion
// déclare cette entreprise (app.organization_id), comme le fait le cloisonnement de l'application.
const ALL_MODULES = ['production', 'quality', 'maintenance', 'inventory', 'sales', 'finance', 'logistics', 'consignment', 'marketing', 'teams'];
const setupClient = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const validationOrganization = await setupClient.organization.upsert({
  where: { slug: 'validation-flow' },
  update: { modules: ALL_MODULES, active: true },
  create: { name: 'Validation Aulia Flow', slug: 'validation-flow', sector: 'MANUFACTURING', modules: ALL_MODULES }
});
await setupClient.$disconnect();
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, options: `-c app.organization_id=${validationOrganization.id}` }) });
const roles = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'];
const usernames = Object.fromEntries(roles.map((role) => [role, `validation_${role.toLowerCase()}`]));
const passwords = Object.fromEntries(roles.map((role) => [role, `Validation!2026_${role}`]));
const home = {
  DG: '/dashboard/overview',
  MANAGER: '/dashboard/manager/operations',
  FINANCE: '/dashboard/finance-team/cash',
  LOGISTICS: '/dashboard/logistics-team/finished-goods',
  PRODUCTION: '/dashboard/atelier/lots',
  MARKETING: '/dashboard/marketing-team/orders',
  DEPOT: '/dashboard/depot-team/stock'
};

function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function seed() {
  const users = {};
  for (const role of roles) {
    users[role] = await prisma.appUser.upsert({
      where: { username: usernames[role] },
      update: {},
      create: {
        username: usernames[role],
        email: `${usernames[role]}@example.invalid`,
        fullName: `Validation ${role}`,
        role,
        ...(role === 'DG' ? { dgSlot: 'primary' } : {}),
        passwordHash: passwordHash(passwords[role])
      }
    });
  }
  const product = await prisma.product.upsert({
    where: { name: 'Validation bouteille 1.5L' },
    update: {},
    create: { name: 'Validation bouteille 1.5L', format: 'Bouteille 1.5 L', unit: 'carton' }
  });
  const customer = await prisma.customer.create({
    data: { name: `Validation client ${Date.now()}`, category: 'Grossiste', creditLimit: '0' }
  });
  const lot = await prisma.productionLot.create({
    data: {
      lotCode: `LOT-VALIDATION-${Date.now()}`,
      productId: product.id,
      lineName: 'Validation Ligne 1',
      shiftName: 'Validation Quart',
      quantity: 25,
      createdById: users.PRODUCTION.id,
      startedAt: new Date()
    }
  });
  return { users, product, customer, lot };
}

async function main() {
  const { users, product, customer, lot } = await seed();
  const base = process.env.ROLE_VALIDATION_URL ?? 'http://localhost:3037';
  const testDate = new Date(Date.UTC(2100, 0, (Math.floor(Date.now() / 86_400_000) % 365) + 1)).toISOString().slice(0, 10);
  const sessions = {};
  const report = [];

  for (const role of roles) {
    const response = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: usernames[role], password: passwords[role] })
    });
    assert(response.ok, `${role}: sign-in returned ${response.status}`);
    const cookie = response.headers.getSetCookie?.()[0]?.split(';')[0] ?? response.headers.get('set-cookie')?.split(';')[0];
    assert(cookie?.startsWith('aulia_session='), `${role}: session cookie missing`);
    sessions[role] = cookie;
    const page = await fetch(`${base}${home[role]}`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert(page.status === 200, `${role}: authorized dashboard returned ${page.status}`);
    report.push(`${role}: connexion + interface autorisée OK`);
  }

  for (let index = 0; index < roles.length; index++) {
    const role = roles[index];
    const otherRole = roles[(index + 1) % roles.length];
    const response = await fetch(`${base}${home[otherRole]}`, { headers: { Cookie: sessions[role] }, redirect: 'manual' });
    assert(response.status === 404, `${role}: unauthorized ${otherRole} dashboard returned ${response.status}`);
    report.push(`${role}: interface ${otherRole} refusée`);
  }

  const post = async (role, path, body, expected = 201) => {
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { Cookie: sessions[role], 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    assert(response.status === expected, `${role}: ${path} returned ${response.status}: ${data.error ?? ''}`);
    return data;
  };

  await post('MANAGER', '/api/entries/production-target', {
    businessDate: testDate, productId: product.id, quantity: 100,
    lineName: 'Validation Ligne 1', shiftName: 'Validation Quart'
  });
  await post('FINANCE', '/api/entries/cash-closure', {
    businessDate: testDate, paymentMode: 'CASH', countedAmount: '0'
  });
  await post('PRODUCTION', '/api/production/lots', {
    productId: product.id, lineName: 'Validation Ligne 1', shiftName: 'Validation Quart',
    quantity: 10, rejected: 0, startedAt: new Date().toISOString(), consumptions: []
  });
  await post('LOGISTICS', '/api/entries/fleet-vehicle', {
    plate: `VAL-${Date.now()}`, driverName: 'Chauffeur Validation'
  });
  await post('MARKETING', '/api/marketing/preorders', {
    customerId: customer.id, shippingMode: 'PICKUP', items: [{ productId: product.id, quantity: 10 }]
  });
  await post('DEPOT', '/api/depot/receipts', {
    lotId: lot.id, acceptedQty: 24, rejectedQty: 1, location: 'Validation A1', visualNote: 'Test isolé'
  });
  await post('DG', '/api/entries/production-target', {
    businessDate: testDate, productId: product.id, quantity: 1
  }, 403);

  const counts = await Promise.all([
    prisma.productionTarget.count({ where: { createdById: users.MANAGER.id } }),
    prisma.cashClosure.count({ where: { closedById: users.FINANCE.id } }),
    prisma.productionLot.count({ where: { createdById: users.PRODUCTION.id } }),
    prisma.fleetVehicle.count({ where: { createdById: users.LOGISTICS.id } }),
    prisma.preorder.count({ where: { createdById: users.MARKETING.id } }),
    prisma.depotReceipt.count({ where: { receivedById: users.DEPOT.id } })
  ]);
  assert(counts.every((count) => count > 0), `Persistence validation counts: ${counts.join(', ')}`);
  report.push('Manager, Finance, Production, Logistique, Marketing et Dépôt : saisie API + persistance PostgreSQL OK');
  report.push('DG : consultation du cockpit + écriture métier refusée OK');
  process.stdout.write(`${report.join('\n')}\n`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
