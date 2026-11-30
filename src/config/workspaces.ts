import type { Icons } from '@/components/icons';
import { REGISTER_ICONS } from '@/lib/registers/fields';
import { capitalize, type ModuleKey, type OrganizationProfile } from '@/lib/organization/catalog';
import type { NavGroup } from '@/types';

/**
 * Espaces de travail par rôle. Chaque page indique le ou les modules dont elle
 * a besoin : une entreprise qui n'a pas activé le module ne voit ni le menu ni
 * la page (le serveur refuse l'accès, même par l'URL).
 */
export type WorkspaceRole = 'AULIA' | 'DG' | 'MANAGER' | 'FINANCE' | 'LOGISTICS' | 'PRODUCTION' | 'MARKETING' | 'DEPOT';

type Page = {
  url: string;
  icon: keyof typeof Icons;
  /** Au moins un de ces modules doit être actif ; vide = toujours visible. */
  anyModule?: ModuleKey[];
  /** Tous ces modules doivent être actifs (en plus de anyModule). */
  allModules?: ModuleKey[];
  title: (p: OrganizationProfile) => string;
};

const v = (p: OrganizationProfile) => p.vocabulary;

export const WORKSPACES: Record<WorkspaceRole, { base: string; home?: string; label: (p: OrganizationProfile) => string; pages: Page[] }> = {
  AULIA: {
    base: '/dashboard/platform',
    label: () => 'Plateforme AULIA',
    pages: [{ url: '/dashboard/platform', icon: 'workspace', title: () => 'Entreprises clientes' }]
  },
  DG: {
    base: '/dashboard',
    label: () => 'Direction générale',
    pages: [
      { url: '/dashboard/overview', icon: 'dashboard', title: () => 'Vue d’ensemble' },
      { url: '/dashboard/production', icon: 'kanban', anyModule: ['production'], title: (p) => `${v(p).operations} & rendement` },
      { url: '/dashboard/logistics', icon: 'product', anyModule: ['logistics', 'inventory'], title: () => 'Stocks & expéditions' },
      { url: '/dashboard/finance', icon: 'billing', anyModule: ['finance'], title: () => 'Trésorerie & créances' },
      { url: '/dashboard/commercial', icon: 'teams', anyModule: ['sales'], title: () => 'Commercial & réseau' },
      { url: '/dashboard/invoices', icon: 'forms', anyModule: ['finance', 'sales'], title: () => 'Facturation' },
      { url: '/dashboard/purchases', icon: 'product', anyModule: ['purchasing'], title: () => 'Fournisseurs & achats' },
      { url: '/dashboard/pos', icon: 'billing', anyModule: ['pos'], title: () => 'Caisse' },
      { url: '/dashboard/accounting', icon: 'forms', anyModule: ['accounting'], title: () => 'Comptabilité' },
      { url: '/dashboard/hr', icon: 'teams', anyModule: ['hr'], title: () => 'RH & paie' },
      { url: '/dashboard/admin/registers', icon: 'forms', anyModule: ['registers'], title: () => 'Concevoir les registres' },
      { url: '/dashboard/admin/sites', icon: 'workspace', title: () => 'Sites & points de vente' },
      { url: '/dashboard/admin/roles', icon: 'badgeCheck', title: () => 'Rôles personnalisés' },
      { url: '/dashboard/admin/users', icon: 'user', title: () => 'Accès utilisateurs' },
      { url: '/dashboard/admin/organization', icon: 'settings', title: () => 'Paramètres de l’entreprise' }
    ]
  },
  MANAGER: {
    base: '/dashboard/manager',
    label: () => 'Espace Manager',
    pages: [
      { url: '/dashboard/manager/operations', icon: 'dashboard', title: () => 'Pilotage opérationnel' },
      { url: '/dashboard/manager/production', icon: 'kanban', anyModule: ['production', 'maintenance'], title: (p) => `${v(p).operations} & incidents` },
      { url: '/dashboard/manager/approvals', icon: 'check', anyModule: ['sales'], allModules: ['inventory'], title: () => 'Approbations & sorties' },
      { url: '/dashboard/manager/purchases', icon: 'billing', anyModule: ['purchasing'], title: () => 'Fournisseurs & achats' },
      { url: '/dashboard/manager/stock', icon: 'product', anyModule: ['inventory'], title: (p) => `Stocks & ${v(p).depot.toLowerCase()}` },
      { url: '/dashboard/manager/catalog', icon: 'forms', anyModule: ['inventory', 'sales'], title: () => 'Catalogue & références' },
      { url: '/dashboard/manager/teams', icon: 'teams', anyModule: ['teams'], title: () => 'Équipes & présences' },
      { url: '/dashboard/manager/hr', icon: 'user', anyModule: ['hr'], title: () => 'Personnel, présences & congés' },
      { url: '/dashboard/manager/team-access', icon: 'user', title: () => 'Comptes utilisateurs' }
    ]
  },
  FINANCE: {
    base: '/dashboard/finance-team',
    label: () => 'Espace Finance',
    pages: [
      { url: '/dashboard/finance-team/cash', icon: 'billing', title: () => 'Caisses & encaissements' },
      { url: '/dashboard/finance-team/invoices', icon: 'forms', anyModule: ['finance', 'sales'], title: () => 'Facturation' },
      { url: '/dashboard/finance-team/sales', icon: 'check', anyModule: ['sales'], allModules: ['inventory'], title: () => 'Validation des ventes' },
      { url: '/dashboard/finance-team/receivables', icon: 'teams', anyModule: ['sales'], title: (p) => `Créances ${v(p).customers.toLowerCase()}` },
      { url: '/dashboard/finance-team/expenses', icon: 'product', title: () => 'Dépenses' },
      { url: '/dashboard/finance-team/purchases', icon: 'billing', anyModule: ['purchasing'], title: () => 'Fournisseurs & achats' },
      { url: '/dashboard/finance-team/pos', icon: 'billing', anyModule: ['pos'], title: () => 'Caisse' },
      { url: '/dashboard/finance-team/accounting', icon: 'forms', anyModule: ['accounting'], title: () => 'Comptabilité' },
      { url: '/dashboard/finance-team/payroll', icon: 'teams', anyModule: ['hr'], title: () => 'Paie' },
      { url: '/dashboard/finance-team/reports', icon: 'forms', title: () => 'Bilan & rapports' }
    ]
  },
  PRODUCTION: {
    base: '/dashboard/atelier',
    label: (p) => `Espace ${v(p).operationsTeam}`,
    pages: [
      { url: '/dashboard/atelier/lots', icon: 'product', title: (p) => `Saisie des ${v(p).lots.toLowerCase()}` },
      { url: '/dashboard/atelier/inputs', icon: 'forms', title: (p) => capitalize(v(p).materials) },
      { url: '/dashboard/atelier/quality', icon: 'badgeCheck', anyModule: ['quality'], title: () => 'Qualité & rebuts' },
      { url: '/dashboard/atelier/maintenance', icon: 'kanban', anyModule: ['maintenance'], title: () => 'Arrêts & maintenance' },
      { url: '/dashboard/atelier/performance', icon: 'dashboard', title: () => 'Rendement du jour' }
    ]
  },
  MARKETING: {
    base: '/dashboard/marketing-team',
    label: (p) => `Espace ${v(p).salesTeam}`,
    pages: [
      { url: '/dashboard/marketing-team/orders', icon: 'product', allModules: ['inventory'], title: (p) => `Commandes ${v(p).customers.toLowerCase()}` },
      { url: '/dashboard/marketing-team/clients', icon: 'teams', title: (p) => capitalize(v(p).customers) },
      { url: '/dashboard/marketing-team/pricing', icon: 'billing', title: () => 'Tarifs & promotions' },
      { url: '/dashboard/marketing-team/zones', icon: 'workspace', anyModule: ['marketing'], title: () => 'Zones de vente' },
      { url: '/dashboard/marketing-team/pos', icon: 'billing', anyModule: ['pos'], title: () => 'Caisse' },
      { url: '/dashboard/marketing-team/analytics', icon: 'dashboard', title: () => 'Analyses & tendances' }
    ]
  },
  LOGISTICS: {
    base: '/dashboard/logistics-team',
    label: () => 'Espace Logistique',
    pages: [
      { url: '/dashboard/logistics-team/finished-goods', icon: 'product', title: (p) => capitalize(v(p).finishedGoods) },
      { url: '/dashboard/logistics-team/dispatch', icon: 'forms', title: () => 'Bons de sortie & véhicules' },
      { url: '/dashboard/logistics-team/inputs', icon: 'teams', title: (p) => capitalize(v(p).materials) },
      { url: '/dashboard/logistics-team/returns', icon: 'workspace', anyModule: ['consignment'], title: (p) => `${capitalize(v(p).containers)} & retours` },
      { url: '/dashboard/logistics-team/inventory', icon: 'dashboard', title: () => 'Mouvements & inventaires' },
      { url: '/dashboard/logistics-team/purchases', icon: 'billing', anyModule: ['purchasing'], title: () => 'Fournisseurs & réceptions' }
    ]
  },
  DEPOT: {
    base: '/dashboard/depot-team',
    home: '/dashboard/depot-team/stock',
    label: (p) => v(p).depot,
    pages: [
      { url: '/dashboard/depot-team/receipts', icon: 'add', anyModule: ['production'], title: () => 'Réception & entrées' },
      { url: '/dashboard/depot-team/loading', icon: 'forms', anyModule: ['sales', 'logistics'], title: () => 'Quai & chargements' },
      { url: '/dashboard/depot-team/stock', icon: 'product', title: () => 'Stock physique' },
      { url: '/dashboard/depot-team/returns', icon: 'workspace', anyModule: ['consignment'], title: (p) => `${capitalize(v(p).containers)} retournés` },
      { url: '/dashboard/depot-team/pos', icon: 'billing', anyModule: ['pos'], title: () => 'Caisse' },
      { url: '/dashboard/depot-team/closing', icon: 'dashboard', title: () => 'Clôture de poste' }
    ]
  }
};

/** Pages communes à tous les rôles. */
export const SHARED_PATHS = ['/dashboard', '/dashboard/profile', '/dashboard/notifications', '/dashboard/intelligence', '/dashboard/registers', '/dashboard/guide'];
export const PLATFORM_PATH = '/dashboard/platform';

const pageEnabled = (page: Pick<Page, 'anyModule' | 'allModules'>, profile: Pick<OrganizationProfile, 'modules'>) =>
  (!page.anyModule?.length || page.anyModule.some((key) => profile.modules.includes(key))) &&
  (!page.allModules?.length || page.allModules.every((key) => profile.modules.includes(key)));

export type PathAccess =
  | { kind: 'shared' }
  | { kind: 'platform' }
  | { kind: 'role'; role: WorkspaceRole; anyModule: ModuleKey[]; allModules?: ModuleKey[] };

/** Rôle et modules exigés pour une URL du tableau de bord ; null si l'URL est inconnue. */
export function resolvePathAccess(pathname: string): PathAccess | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (SHARED_PATHS.some((shared) => path === shared || (shared !== '/dashboard' && path.startsWith(`${shared}/`)))) return { kind: 'shared' };
  if (path === PLATFORM_PATH || path.startsWith(`${PLATFORM_PATH}/`)) return { kind: 'platform' };
  // Les espaces dédiés passent avant la Direction générale, dont la base est /dashboard.
  const roles = (Object.keys(WORKSPACES) as WorkspaceRole[]).sort((a, b) => WORKSPACES[b].base.length - WORKSPACES[a].base.length);
  for (const role of roles) {
    const workspace = WORKSPACES[role];
    const page = workspace.pages.find((item) => path === item.url || path.startsWith(`${item.url}/`));
    if (page) return { kind: 'role', role, anyModule: page.anyModule ?? [], ...(page.allModules ? { allModules: page.allModules } : {}) };
    // Pages secondaires d'un espace dédié (profil, notifications…) sans module particulier.
    if (role !== 'DG' && (path === workspace.base || path.startsWith(`${workspace.base}/`))) {
      return { kind: 'role', role, anyModule: [] };
    }
  }
  return null;
}

export function isPathEnabled(access: PathAccess, profile: OrganizationProfile) {
  return access.kind !== 'role' || pageEnabled(access, profile);
}

/** Registre sur mesure visible dans le menu. */
export type NavRegister = { slug: string; name: string; icon: string };

/** Menu du rôle, filtré selon les modules de l'entreprise et formulé avec son vocabulaire. */
export function buildNavGroups(
  role: WorkspaceRole,
  profile: OrganizationProfile,
  options: { isPlatformAdmin?: boolean; registers?: NavRegister[]; customPages?: readonly string[] | null } = {}
): NavGroup[] {
  const workspace = WORKSPACES[role];
  // Les comptes AULIA n'ont pas d'activité propre : seulement la gestion des entreprises clientes.
  if (role === 'AULIA') {
    return [{ label: workspace.label(profile), items: workspace.pages.map((page) => ({ title: page.title(profile), url: page.url, icon: page.icon, isActive: false, items: [] })) }];
  }
  // Rôle personnalisé : uniquement les pages choisies par le DG, regroupées par espace.
  const workGroups: NavGroup[] = options.customPages
    ? (Object.keys(WORKSPACES) as WorkspaceRole[])
        .filter((key) => key !== 'AULIA')
        .map((key) => ({
          label: WORKSPACES[key].label(profile),
          items: WORKSPACES[key].pages
            .filter((page) => options.customPages!.includes(page.url) && pageEnabled(page, profile))
            .map((page) => ({ title: page.title(profile), url: page.url, icon: page.icon, isActive: false, items: [] }))
        }))
        .filter((group) => group.items.length > 0)
    : [
        {
          label: workspace.label(profile),
          items: workspace.pages
            .filter((page) => pageEnabled(page, profile))
            .map((page) => ({ title: page.title(profile), url: page.url, icon: page.icon, isActive: false, items: [] }))
        }
      ];
  const groups: NavGroup[] = [
    ...workGroups,
    ...(options.registers?.length && profile.modules.includes('registers')
      ? [
          {
            label: 'Registres',
            items: options.registers.map((register) => ({
              title: register.name,
              url: `/dashboard/registers/${register.slug}`,
              icon: (register.icon in REGISTER_ICONS ? register.icon : 'forms') as keyof typeof Icons,
              isActive: false,
              items: []
            }))
          }
        ]
      : []),
    {
      label: 'Analyse',
      items: [
        { title: 'Intelligence', url: '/dashboard/intelligence', icon: 'sparkles', isActive: false, items: [] },
        { title: 'Guide d’utilisation', url: '/dashboard/guide', icon: 'help', isActive: false, items: [] }
      ]
    }
  ];
  if (options.isPlatformAdmin && role === 'DG') {
    groups.push({
      label: 'AULIA',
      items: [{ title: 'Entreprises clientes', url: PLATFORM_PATH, icon: 'workspace', isActive: false, items: [] }]
    });
  }
  return groups;
}

export function homeForRole(role: WorkspaceRole, profile: OrganizationProfile): string {
  const workspace = WORKSPACES[role];
  const preferred = workspace.pages.find((item) => item.url === workspace.home && pageEnabled(item, profile));
  const page = preferred ?? workspace.pages.find((item) => pageEnabled(item, profile));
  return page?.url ?? '/dashboard/intelligence';
}

export function profilePathForRole(role: WorkspaceRole) {
  return role === 'DG' ? '/dashboard/profile' : `${WORKSPACES[role].base}/profile`;
}

export function notificationsPathForRole(role: WorkspaceRole) {
  return role === 'DG' ? '/dashboard/notifications' : `${WORKSPACES[role].base}/notifications`;
}

/* ---------- Rôles personnalisés ---------- */

/** Pages réservées au DG et à la gestion des comptes : jamais déléguées par un rôle personnalisé. */
const NON_DELEGABLE = ['/dashboard/admin', '/dashboard/manager/team-access', PLATFORM_PATH];

export type AssignablePage = { url: string; role: WorkspaceRole; group: string; title: string };

/** Pages qu'un rôle personnalisé peut ouvrir, dans tous les espaces, selon les modules actifs. */
export function assignablePages(profile: OrganizationProfile): AssignablePage[] {
  return (Object.keys(WORKSPACES) as WorkspaceRole[])
    .filter((role) => role !== 'AULIA')
    .flatMap((role) =>
      WORKSPACES[role].pages
        .filter((page) => pageEnabled(page, profile) && !NON_DELEGABLE.some((prefix) => page.url === prefix || page.url.startsWith(`${prefix}/`)))
        .map((page) => ({ url: page.url, role, group: WORKSPACES[role].label(profile), title: page.title(profile) }))
    );
}

/** Garde uniquement des pages existantes et délégables. */
export function sanitizeCustomPages(pages: readonly string[]): string[] {
  const known = new Set(
    (Object.keys(WORKSPACES) as WorkspaceRole[])
      .filter((role) => role !== 'AULIA')
      .flatMap((role) => WORKSPACES[role].pages.map((page) => page.url))
      .filter((url) => !NON_DELEGABLE.some((prefix) => url === prefix || url.startsWith(`${prefix}/`)))
  );
  return [...new Set(pages.filter((url) => known.has(url)))];
}

/** Rôles d'accès (API) déduits des pages d'un rôle personnalisé. */
export function rolesForPages(pages: readonly string[]): WorkspaceRole[] {
  const roles = new Set<WorkspaceRole>();
  for (const role of Object.keys(WORKSPACES) as WorkspaceRole[]) {
    if (role === 'AULIA') continue;
    if (WORKSPACES[role].pages.some((page) => pages.includes(page.url))) roles.add(role);
  }
  return [...roles];
}

/** Une URL est-elle ouverte à ce rôle personnalisé ? (pages choisies + profil/notifications des espaces concernés) */
export function customRoleAllows(pathname: string, pages: readonly string[]): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (pages.some((url) => path === url || path.startsWith(`${url}/`))) return true;
  return rolesForPages(pages).some((role) => {
    const base = WORKSPACES[role].base;
    return role !== 'DG' && (path === `${base}/profile` || path === `${base}/notifications` || path.startsWith(`${base}/profile/`));
  });
}

export function homeForCustomRole(pages: readonly string[], profile: OrganizationProfile): string {
  const page = assignablePages(profile).find((item) => pages.includes(item.url));
  return page?.url ?? '/dashboard/intelligence';
}
