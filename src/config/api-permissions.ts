/**
 * Droits fins des rôles personnalisés côté serveur : chaque API n'est ouverte
 * qu'aux pages qui l'utilisent. Un compte doté d'un rôle personnalisé ne peut
 * appeler une API que si l'une de ses pages y figure (sinon : refus).
 */
const POS = ['/dashboard/pos', '/dashboard/finance-team/pos', '/dashboard/marketing-team/pos', '/dashboard/depot-team/pos'];
const INVOICES = ['/dashboard/invoices', '/dashboard/finance-team/invoices'];
const PURCHASES = ['/dashboard/purchases', '/dashboard/manager/purchases', '/dashboard/finance-team/purchases', '/dashboard/logistics-team/purchases'];
const ACCOUNTING = ['/dashboard/accounting', '/dashboard/finance-team/accounting'];
const HR = ['/dashboard/hr', '/dashboard/manager/hr'];
const PAYROLL = ['/dashboard/hr', '/dashboard/finance-team/payroll'];
const CATALOG = ['/dashboard/manager/catalog'];

/** Formulaire de saisie (/api/entries/<nom>) → pages qui l'affichent. */
export const ENTRY_PAGES: Record<string, string[]> = {
  'production-target': ['/dashboard/manager/production', '/dashboard/manager/operations'],
  'team-shift': ['/dashboard/manager/teams'],
  'manager-shipment-approval': ['/dashboard/manager/approvals'],
  'cash-closure': ['/dashboard/finance-team/cash'],
  expense: ['/dashboard/finance-team/expenses'],
  'customer-credit-limit': ['/dashboard/finance-team/receivables'],
  'production-lot': ['/dashboard/atelier/lots'],
  'supply-request': ['/dashboard/atelier/inputs'],
  'quality-check': ['/dashboard/atelier/quality'],
  'machine-downtime': ['/dashboard/atelier/maintenance'],
  'material-receipt': ['/dashboard/logistics-team/inputs'],
  'fleet-vehicle': ['/dashboard/logistics-team/dispatch'],
  'depot-transfer': ['/dashboard/logistics-team/finished-goods', '/dashboard/logistics-team/dispatch'],
  material: CATALOG,
  tariff: ['/dashboard/marketing-team/pricing'],
  campaign: ['/dashboard/marketing-team/pricing', '/dashboard/marketing-team/zones'],
  'depot-loading': ['/dashboard/depot-team/loading'],
  'depot-return': ['/dashboard/depot-team/returns'],
  'depot-stock-entry': ['/dashboard/depot-team/stock', '/dashboard/depot-team/receipts'],
  'inventory-count': ['/dashboard/depot-team/stock', '/dashboard/depot-team/closing']
};

/** Préfixe d'API → pages autorisées. L'ordre compte : le premier préfixe qui correspond s'applique. */
export const API_PAGES: [string, string[] | 'any'][] = [
  // Ouvertes à tout compte connecté (droits propres vérifiés par l'API)
  ['/api/notifications', 'any'],
  // ANIMA limite elle-même ses réponses au rôle ; ses saisies passent par les API contrôlées ci-dessous.
  ['/api/anima', 'any'],
  ['/api/profile', 'any'],
  ['/api/registers', 'any'],
  ['/api/auth', 'any'],
  // Métier
  ['/api/pos', POS],
  ['/api/finance/invoices', INVOICES],
  ['/api/finance/payments', ['/dashboard/finance-team/cash', '/dashboard/finance-team/receivables', '/dashboard/finance-team/sales']],
  ['/api/finance/preorders', ['/dashboard/finance-team/sales']],
  ['/api/finance/shipments', ['/dashboard/finance-team/sales']],
  ['/api/finance/rates', [...POS, ...INVOICES, '/dashboard/finance-team/cash', ...ACCOUNTING]],
  ['/api/purchasing', PURCHASES],
  ['/api/accounting', ACCOUNTING],
  ['/api/hr/payroll', PAYROLL],
  ['/api/hr/advances', PAYROLL],
  ['/api/hr/settings', ['/dashboard/hr']],
  ['/api/hr', [...HR, '/dashboard/finance-team/payroll']],
  ['/api/sites/transfers', ['/dashboard/manager/stock', '/dashboard/logistics-team/inventory']],
  ['/api/sites/prices', [...POS, '/dashboard/marketing-team/pricing']],
  ['/api/sites', 'any'],
  ['/api/depot/receipts', ['/dashboard/depot-team/receipts']],
  ['/api/depot/supply-requests', ['/dashboard/depot-team/stock', '/dashboard/logistics-team/inputs', '/dashboard/manager/operations']],
  ['/api/manager/daily-closure', ['/dashboard/manager/operations']],
  ['/api/marketing/customers', ['/dashboard/marketing-team/clients', '/dashboard/marketing-team/orders', ...CATALOG, ...INVOICES]],
  ['/api/marketing/preorders', ['/dashboard/marketing-team/orders']],
  ['/api/materials', CATALOG],
  ['/api/products', CATALOG],
  ['/api/production/lots', ['/dashboard/atelier/lots']]
];

/** Une API peut-elle être appelée par un rôle personnalisé disposant de ces pages ? */
export function apiAllowedForPages(apiPath: string | null, pages: readonly string[]): boolean {
  if (!apiPath) return false;
  const path = apiPath.replace(/\/+$/, '');
  const owns = (allowed: readonly string[]) => allowed.some((page) => pages.includes(page));
  const entry = /^\/api\/entries\/([^/]+)$/.exec(path);
  if (entry) return owns(ENTRY_PAGES[entry[1]] ?? []);
  const rule = API_PAGES.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  if (!rule) return false;
  return rule[1] === 'any' || owns(rule[1]);
}
