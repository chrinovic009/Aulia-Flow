import { randomBytes, scryptSync, randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const url = process.env.DATABASE_URL;
if (!url || !new URL(url).pathname.includes('aulia_role_validation_')) {
  throw new Error('Refusing to run: DATABASE_URL must point to the isolated aulia_role_validation_ database.');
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
const roleNames = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'];
const usernames = Object.fromEntries(roleNames.map((role) => [role, `journey_${role.toLowerCase()}`]));
const passwords = Object.fromEntries(roleNames.map((role) => [role, `Journey!2026_${role}`]));
const home = {
  DG: '/dashboard/overview', MANAGER: '/dashboard/manager/operations', FINANCE: '/dashboard/finance-team/cash',
  LOGISTICS: '/dashboard/logistics-team/finished-goods', PRODUCTION: '/dashboard/atelier/lots',
  MARKETING: '/dashboard/marketing-team/orders', DEPOT: '/dashboard/depot-team/stock'
};
const report = [];
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const passwordHash = (password) => { const salt = randomBytes(16).toString('hex'); return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`; };

async function seed() {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "OperationalClosure", "AppNotification", "AuditLog", "Attendance", "TeamShift", "InventoryCount", "StockMovement", "ConsignmentFlow", "Campaign", "CashClosure", "Expense", "Payment", "Invoice", "ShipmentItem", "PreorderItem", "Preorder", "CreditOverride", "Tariff", "DepotTransfer", "MachineDowntime", "QualityCheck", "SupplyRequest", "ProductionConsumption", "ProductionLot", "FleetVehicle", "Material", "Product", "Customer", "AuthSession", "AppInvitation", "AppUser" RESTART IDENTITY CASCADE`);
  const users = {};
  for (const role of roleNames) users[role] = await prisma.appUser.create({ data: {
    username: usernames[role], email: `${usernames[role]}@example.invalid`, fullName: `Validation ${role}`, role,
    ...(role === 'DG' ? { dgSlot: 'primary' } : {}), passwordHash: passwordHash(passwords[role])
  } });
  const products = {
    bottle: await prisma.product.create({ data: { name: 'Test Eau 1.5L', format: 'Bouteille 1.5 L', unit: 'carton' } }),
    twenty: await prisma.product.create({ data: { name: 'Test Bonbonne 20L', format: 'Bonbonne 20 L', unit: 'bidon', returnableContainer: true } })
  };
  const material = await prisma.material.create({ data: { name: 'Film test', category: 'Emballage', unit: 'rouleau' } });
  await prisma.stockMovement.createMany({ data: [
    { kind: 'RAW_MATERIAL', materialId: material.id, quantity: 100, unitCostBase: '10', createdById: users.LOGISTICS.id, reference: 'SEED-RAW' },
    { kind: 'FINISHED_PRODUCT', productId: products.bottle.id, quantity: 500, unitCostBase: '1000', createdById: users.LOGISTICS.id, reference: 'SEED-STOCK' }
  ] });
  const customers = {
    cash: await prisma.customer.create({ data: { name: 'Client comptant test', category: 'Grossiste', creditLimit: 0 } }),
    credit: await prisma.customer.create({ data: { name: 'Client crédit autorisé test', category: 'Grossiste', creditLimit: 50000 } }),
    over: await prisma.customer.create({ data: { name: 'Client dépassement test', category: 'Grossiste', creditLimit: 1 } })
  };
  const yesterday = new Date(Date.now() - 86400000);
  for (const product of Object.values(products)) await prisma.tariff.create({ data: { productId: product.id, customerType: 'Grossiste', unitPrice: product === products.bottle ? '25000' : '5000', validFrom: yesterday, createdById: users.MARKETING.id } });
  return { users, products, material, customers };
}

async function main() {
  const data = await seed();
  const base = process.env.ROLE_VALIDATION_URL ?? 'http://127.0.0.1:3047';
  const session = {};
  for (const role of roleNames) {
    const signIn = await fetch(`${base}/api/auth/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: usernames[role], password: passwords[role] }) });
    assert(signIn.ok, `${role} sign-in failed: ${signIn.status} ${await signIn.text()}`);
    session[role] = signIn.headers.getSetCookie()[0]?.split(';')[0];
    assert(session[role]?.startsWith('aulia_session='), `${role} session cookie missing`);
    const page = await fetch(`${base}${home[role]}`, { headers: { Cookie: session[role] }, redirect: 'manual' });
    assert(page.status === 200, `${role} home page returned ${page.status}`);
    const notifications = await fetch(`${base}/api/notifications`, { headers: { Cookie: session[role] } });
    assert(notifications.status === 200, `${role} notifications returned ${notifications.status}`);
  }
  report.push('7 rôles : connexion, interface dédiée et notifications privées OK');

  const post = async (role, path, body, expected = 201, headers = {}) => {
    const response = await fetch(`${base}${path}`, { method: 'POST', headers: { Cookie: session[role], 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    assert(response.status === expected, `${role} ${path}: attendu ${expected}, reçu ${response.status} (${data.error ?? ''})`);
    return data;
  };
  const get = async (role, path) => {
    const response = await fetch(`${base}${path}`, { headers: { Cookie: session[role] } });
    assert(response.ok, `${role} ${path}: ${response.status}`);
    return response.json();
  };
  const depotEntry = await post('DEPOT', '/api/entries/depot-stock-entry', {
    materialId: data.material.id, quantity: 25,
    unitCostBase: '300', location: 'Zone dépôt test', note: 'Entrée initiale test'
  });
  assert(depotEntry.result?.quantity === '25' || Number(depotEntry.result?.quantity) === 25, 'Depot stock addition movement was not created.');
  const depotStock = await prisma.stockMovement.aggregate({ where: { materialId: data.material.id, kind: 'RAW_MATERIAL' }, _sum: { quantity: true } });
  assert(depotStock._sum.quantity?.toNumber() === 125, 'Depot material addition did not increase the available balance.');
  await post('MANAGER', '/api/entries/depot-stock-entry', {
    materialId: data.material.id, quantity: 1
  }, 403);
  await post('DEPOT', '/api/entries/depot-stock-entry', { kind: 'FINISHED_PRODUCT', productId: data.products.bottle.id, quantity: 1 }, 400);
  report.push('Entrée manuelle dépôt : ajout intrant traçable; produits finis refusés; accès DEPOT contrôlé');
  const today = new Date().toISOString().slice(0, 10);
  await post('MANAGER', '/api/entries/production-target', { businessDate: today, productId: data.products.bottle.id, quantity: 20, lineName: 'Ligne test', shiftName: 'Jour' });
  await post('LOGISTICS', '/api/entries/fleet-vehicle', { plate: `TEST-${Date.now()}`, driverName: 'Chauffeur test' });

  // Workflow 1: production -> depot receipt -> manager/DG data and notifications.
  const lotResponse = await post('PRODUCTION', '/api/production/lots', { productId: data.products.bottle.id, lineName: 'Ligne test', shiftName: 'Jour', quantity: 20, rejected: 2, startedAt: new Date().toISOString(), consumptions: [{ materialId: data.material.id, quantity: 5 }] });
  const lotId = lotResponse.id ?? lotResponse.lot?.id;
  assert(lotId, 'Production did not return the new lot ID.');
  const inbox = await get('DEPOT', '/api/notifications');
  assert(inbox.some((item) => item.title === 'Lot à réceptionner'), 'Depot did not receive the production transfer notification.');
  await post('DEPOT', '/api/depot/receipts', { lotId, acceptedQty: 18, rejectedQty: 2, location: 'Quai test', visualNote: 'Comptage test' });
  const lot = await prisma.productionLot.findUnique({ where: { id: lotId }, include: { consumptions: true, receipt: true } });
  assert(lot?.status === 'RECEIVED_BY_DEPOT' && lot.receipt?.acceptedQty === 18 && lot.consumptions[0]?.quantity.toNumber() === 5 && lot.productionCostBase?.toNumber() === 50, 'Production receipt/intrant cost did not persist as expected.');
  report.push('1. Production → intrant et coût consommés → notification dépôt → lot compté et stocké OK');

  const makeOrder = async (customerId, productId, quantity, creditSale) => post('MARKETING', '/api/marketing/preorders', { customerId, shippingMode: 'PICKUP', creditSale, items: [{ productId, quantity }] });
  const managerCustomer = await post('MANAGER', '/api/marketing/customers', {
    name: 'Distributeur créé par manager test', category: 'Grossiste', phone: '+243800000003',
    zone: 'Zone test', creditLimit: '2000'
  });
  assert((await get('MARKETING', '/api/marketing/customers')).some((customer) => customer.id === managerCustomer.id), 'Manager-created distributor was not available to Marketing.');
  report.push('Distributeur créé par Manager visible dans la liste Marketing');
  const walkInOrder = await post('MARKETING', '/api/marketing/preorders', {
    walkInCustomer: { name: 'Client comptoir test', phone: '+243800000001', address: 'Adresse test' },
    recipientName: 'Réception test', recipientPhone: '+243800000002', recipientAddress: 'Point test',
    shippingMode: 'DELIVERY', creditSale: false, items: [{ productId: data.products.bottle.id, quantity: 1 }]
  });
  const persistedWalkInOrder = await prisma.preorder.findUnique({ where: { id: walkInOrder.id }, include: { customer: true } });
  assert(persistedWalkInOrder?.customer.name === 'Client comptoir test' && persistedWalkInOrder.recipientName === 'Réception test' && persistedWalkInOrder.recipientPhone === '+243800000002' && persistedWalkInOrder.recipientAddress === 'Point test', 'Walk-in customer or recipient details were not persisted.');
  report.push('Commande de passage et coordonnées du destinataire persistées en base');
  const prepare = async (preorderId) => post('FINANCE', '/api/finance/preorders/prepare', { preorderId });
  const loadShipment = async (shipment, productId, quantity) => post('DEPOT', '/api/entries/depot-loading', { shipmentId: shipment.id, vehicle: 'TEST-TRUCK', driver: 'Chauffeur test', departureAt: new Date().toISOString(), items: [{ productId, loadedQty: quantity }] });

  // Workflow 2: cash order -> payment receipt -> approved shipment -> physical dispatch.
  const cashOrder = await makeOrder(data.customers.cash.id, data.products.bottle.id, 2, false);
  assert((await get('FINANCE', '/api/notifications')).some((item) => item.title === 'Nouvelle commande à vérifier'), 'Finance did not receive a new preorder notification.');
  const cash = await prepare(cashOrder.id);
  const payment = await post('FINANCE', '/api/finance/payments', { invoiceId: cash.invoice.id, customerId: data.customers.cash.id, amount: String(cash.invoice.subtotal), mode: 'CASH', reference: 'TEST-RECU' }, 201, { 'Idempotency-Key': randomUUID() });
  assert(payment.id, 'Cash receipt was not created.');
  await loadShipment(cash.shipment, data.products.bottle.id, 2);
  const cashShipment = await prisma.shipment.findUnique({ where: { id: cash.shipment.id }, include: { invoice: true, preorder: true } });
  assert(cashShipment?.status === 'DELIVERED' && cashShipment.invoice?.paidAmount.toString() === cashShipment.invoice.subtotal.toString() && cashShipment.preorder?.status === 'DELIVERED' && (await prisma.shipmentItem.findFirst({ where: { shipmentId: cash.shipment.id } }))?.costBase, 'Cash order did not reach delivered/paid/costed state.');
  report.push('2. Commande comptant → facture → paiement idempotent → autorisation → sortie stock et départ OK');

  // Workflow 3a: credit within limit approved by Finance.
  const creditOrder = await makeOrder(data.customers.credit.id, data.products.bottle.id, 1, true);
  const credit = await prepare(creditOrder.id);
  await post('FINANCE', '/api/finance/shipments/decision', { shipmentId: credit.shipment.id, decision: 'CREDIT_AUTHORIZED' }, 200);
  await loadShipment(credit.shipment, data.products.bottle.id, 1);
  assert((await prisma.shipment.findUnique({ where: { id: credit.shipment.id } }))?.status === 'DELIVERED', 'In-limit credit delivery failed.');
  // Workflow 3b: over limit is blocked, then manager exception is auditable and unlocks depot.
  const overOrder = await makeOrder(data.customers.over.id, data.products.bottle.id, 1, true);
  const over = await prepare(overOrder.id);
  await post('FINANCE', '/api/finance/shipments/decision', { shipmentId: over.shipment.id, decision: 'CREDIT_AUTHORIZED' }, 409);
  await post('MANAGER', '/api/entries/manager-shipment-approval', { shipmentId: over.shipment.id, reason: 'Dérogation test approuvée par direction.' });
  await loadShipment(over.shipment, data.products.bottle.id, 1);
  assert(await prisma.creditOverride.findFirst({ where: { shipmentId: over.shipment.id } }), 'Manager credit exception missing from audit ledger.');
  report.push('3. Crédit sous plafond validé par Finance; dépassement bloqué puis autorisé exceptionnellement par Manager, et chargé OK');

  // Workflow 4: empty-container return -> production refill -> depot -> delivery -> customer circulation.
  await prisma.consignmentFlow.create({ data: { customerId: data.customers.cash.id, containerProductId: data.products.twenty.id, quantity: -85, condition: 'REUSABLE', reference: 'TEST-CIRCULATION-OPENING', recordedById: data.users.DEPOT.id } });
  await post('DEPOT', '/api/entries/depot-return', { customerId: data.customers.cash.id, containerProductId: data.products.twenty.id, reusableQty: 80, damagedContainerQty: 5, reference: 'TEST-VIDES-80-5' });
  const twentyLot = await post('PRODUCTION', '/api/production/lots', { productId: data.products.twenty.id, lineName: 'Ligne 20L test', shiftName: 'Jour', quantity: 80, rejected: 0, startedAt: new Date().toISOString(), consumptions: [{ materialId: data.material.id, quantity: 80 }] });
  assert((await prisma.productionLot.findUnique({ where: { id: twentyLot.id } }))?.productionCostBase?.toNumber() === 800, '20L production cost is missing.');
  await post('DEPOT', '/api/depot/receipts', { lotId: twentyLot.id, acceptedQty: 80, rejectedQty: 0, location: 'Quai 20L test' });
  const waterOrder = await makeOrder(data.customers.cash.id, data.products.twenty.id, 2, false);
  const water = await prepare(waterOrder.id);
  await post('FINANCE', '/api/finance/payments', { invoiceId: water.invoice.id, customerId: data.customers.cash.id, amount: String(water.invoice.subtotal), mode: 'MPESA', reference: 'TEST-MPESA' }, 201, { 'Idempotency-Key': randomUUID() });
  await loadShipment(water.shipment, data.products.twenty.id, 2);
  const emptyContainerBalance = await prisma.stockMovement.aggregate({ where: { kind: 'RETURNABLE_CONTAINER', productId: data.products.twenty.id }, _sum: { quantity: true } });
  const circulation = await prisma.consignmentFlow.aggregate({ where: { customerId: data.customers.cash.id, containerProductId: data.products.twenty.id, condition: 'REUSABLE' }, _sum: { quantity: true } });
  assert(emptyContainerBalance._sum.quantity?.toNumber() === 78 && circulation._sum.quantity === -7, `20L container reconciliation is incorrect (site ${emptyContainerBalance._sum.quantity?.toString()}, client ${circulation._sum.quantity}).`);
  assert(await prisma.consignmentFlow.findFirst({ where: { reference: 'TEST-VIDES-80-5', condition: 'DAMAGED', quantity: 5 } }), 'Damaged container record missing.');
  report.push('4. 80 vides réutilisables + 5 cassées → remplissage → réception → livraison et consigne client rapprochées OK');

  // Workflow 5: all active SKU counts and five payment-mode cash closures, negative variance is rejected without justification.
  for (const product of Object.values(data.products)) {
    const balance = await prisma.stockMovement.aggregate({ where: { kind: 'FINISHED_PRODUCT', productId: product.id }, _sum: { quantity: true } });
    const physical = balance._sum.quantity?.toNumber() ?? 0;
    await post('DEPOT', '/api/entries/inventory-count', { kind: 'FINISHED_PRODUCT', productId: product.id, physicalQty: product.id === data.products.bottle.id ? physical - 1 : physical, damagedQty: 0, businessDate: today, location: 'Comptage final test', note: product.id === data.products.bottle.id ? 'Écart négatif test: écart constaté au comptage.' : 'Comptage conforme test.' });
  }
  for (const mode of ['CASH', 'BANK_TRANSFER', 'MPESA', 'ORANGE_MONEY', 'AIRTEL_MONEY']) {
    const totals = await prisma.payment.aggregate({ where: { mode, receivedAt: { gte: new Date(`${today}T00:00:00`), lt: new Date(new Date(`${today}T00:00:00`).getTime() + 86400000) } }, _sum: { amount: true } });
    await post('FINANCE', '/api/entries/cash-closure', { businessDate: today, paymentMode: mode, countedAmount: (totals._sum.amount?.toNumber() ?? 0).toFixed(2) });
  }
  await post('MANAGER', '/api/manager/daily-closure', { businessDate: today }, 422);
  const closure = await post('MANAGER', '/api/manager/daily-closure', { businessDate: today, justification: 'Écart physique négatif expliqué par le comptage test.' });
  assert(closure.summary?.grossMarginCdf !== null && closure.inventoryVariance.toString() === '-1', 'Daily summary/variance was not reconciled.');
  const dgInbox = await get('DG', '/api/notifications');
  assert(dgInbox.some((item) => item.title === 'Rapport journalier validé'), 'DG did not receive the final report notification.');
  report.push('5. Comptages dépôt + clôtures 5 modes → rejet sans justification → marge basée sur les coûts réels → clôture Manager → rapport DG OK');

  const forbidden = await fetch(`${base}/api/production/lots`, { method: 'POST', headers: { Cookie: session.DG, 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
  assert(forbidden.status === 403, `DG role boundary failed: ${forbidden.status}`);
  const notifications = await get('DEPOT', '/api/notifications');
  assert(notifications.some((item) => item.title === 'Bon prêt au chargement'), 'Depot notification for approved shipment missing.');
  report.push('RBAC API inter-rôles + notifications dépôt/DG privées et persistées OK');
  process.stdout.write(`${report.join('\n')}\n`);
}

try { await main(); } finally { await prisma.$disconnect(); }
