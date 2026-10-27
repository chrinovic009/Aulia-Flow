import { NavGroup } from '@/types';

/** Navigation currently scoped to the Direction Générale workspace. */
export const navGroups: NavGroup[] = [
  {
    label: 'Direction générale',
    items: [
      {
        title: 'Vue d’ensemble',
        url: '/dashboard/overview',
        icon: 'dashboard',
        isActive: false,
        shortcut: ['d', 'd'],
        items: []
      },
      {
        title: 'Production & rendement',
        url: '/dashboard/production',
        icon: 'kanban',
        isActive: false,
        items: []
      },
      {
        title: 'Logistique & expéditions',
        url: '/dashboard/logistics',
        icon: 'product',
        isActive: false,
        items: []
      },
      {
        title: 'Trésorerie & créances',
        url: '/dashboard/finance',
        icon: 'billing',
        isActive: false,
        items: []
      },
      {
        title: 'Commercial & réseau',
        url: '/dashboard/commercial',
        icon: 'teams',
        isActive: false,
        items: []
      },
      {
        title: 'Accès utilisateurs',
        url: '/dashboard/admin/users',
        icon: 'user',
        isActive: false,
        items: []
      }
    ]
  },
];

/** Separate navigation tree for Manager routes; it contains no DG destinations. */
export const managerNavGroups: NavGroup[] = [
  {
    label: 'Espace Manager',
    items: [
      { title: 'Pilotage opérationnel', url: '/dashboard/manager/operations', icon: 'dashboard', isActive: false, items: [] },
      { title: 'Production & incidents', url: '/dashboard/manager/production', icon: 'kanban', isActive: false, items: [] },
      { title: 'Approbations & sorties', url: '/dashboard/manager/approvals', icon: 'check', isActive: false, items: [] },
      { title: 'Stocks & entrepôt', url: '/dashboard/manager/stock', icon: 'product', isActive: false, items: [] },
      { title: 'Références usine', url: '/dashboard/manager/catalog', icon: 'forms', isActive: false, items: [] },
      { title: 'Équipes & présences', url: '/dashboard/manager/teams', icon: 'teams', isActive: false, items: [] },
      { title: 'Comptes utilisateurs', url: '/dashboard/manager/team-access', icon: 'user', isActive: false, items: [] }
    ]
  },
];

/** Separate navigation tree for the Finance workspace; no DG or Manager destinations. */
export const financeNavGroups: NavGroup[] = [
  {
    label: 'Espace Finance',
    items: [
      { title: 'Caisses & encaissements', url: '/dashboard/finance-team/cash', icon: 'billing', isActive: false, items: [] },
      { title: 'Validation des ventes', url: '/dashboard/finance-team/sales', icon: 'check', isActive: false, items: [] },
      { title: 'Créances clients', url: '/dashboard/finance-team/receivables', icon: 'teams', isActive: false, items: [] },
      { title: 'Dépenses & intrants', url: '/dashboard/finance-team/expenses', icon: 'product', isActive: false, items: [] },
      { title: 'Bilan & rapports', url: '/dashboard/finance-team/reports', icon: 'forms', isActive: false, items: [] }
    ]
  },
];

/** Separate navigation tree for the Production workspace. */
export const productionNavGroups: NavGroup[] = [
  {
    label: 'Espace Production',
    items: [
      { title: 'Saisie des lots', url: '/dashboard/atelier/lots', icon: 'product', isActive: false, items: [] },
      { title: 'Intrants & matières', url: '/dashboard/atelier/inputs', icon: 'forms', isActive: false, items: [] },
      { title: 'Qualité & rebuts', url: '/dashboard/atelier/quality', icon: 'badgeCheck', isActive: false, items: [] },
      { title: 'Arrêts & maintenance', url: '/dashboard/atelier/maintenance', icon: 'kanban', isActive: false, items: [] },
      { title: 'Rendement du jour', url: '/dashboard/atelier/performance', icon: 'dashboard', isActive: false, items: [] }
    ]
  },
];

/** Separate navigation tree for the Marketing workspace. */
export const marketingNavGroups: NavGroup[] = [
  {
    label: 'Espace Marketing',
    items: [
      { title: 'Commandes clients', url: '/dashboard/marketing-team/orders', icon: 'product', isActive: false, items: [] },
      { title: 'Clients & distributeurs', url: '/dashboard/marketing-team/clients', icon: 'teams', isActive: false, items: [] },
      { title: 'Tarifs & promotions', url: '/dashboard/marketing-team/pricing', icon: 'billing', isActive: false, items: [] },
      { title: 'Zones de vente', url: '/dashboard/marketing-team/zones', icon: 'workspace', isActive: false, items: [] },
      { title: 'Analyses & tendances', url: '/dashboard/marketing-team/analytics', icon: 'dashboard', isActive: false, items: [] }
    ]
  },
];

/** Separate navigation tree for the Logistics workspace. */
export const logisticsNavGroups: NavGroup[] = [
  {
    label: 'Espace Logistique',
    items: [
      { title: 'Produits finis & magasin', url: '/dashboard/logistics-team/finished-goods', icon: 'product', isActive: false, items: [] },
      { title: 'Bons de sortie & camions', url: '/dashboard/logistics-team/dispatch', icon: 'forms', isActive: false, items: [] },
      { title: 'Intrants & emballages', url: '/dashboard/logistics-team/inputs', icon: 'teams', isActive: false, items: [] },
      { title: 'Consignes & retours', url: '/dashboard/logistics-team/returns', icon: 'workspace', isActive: false, items: [] },
      { title: 'Mouvements & inventaires', url: '/dashboard/logistics-team/inventory', icon: 'dashboard', isActive: false, items: [] }
    ]
  },
];

export const depotNavGroups: NavGroup[] = [
  { label: 'Dépôt', items: [
    { title: 'Réception & entrées', url: '/dashboard/depot-team/receipts', icon: 'add', isActive: false, items: [] },
    { title: 'Quai & chargements', url: '/dashboard/depot-team/loading', icon: 'forms', isActive: false, items: [] },
    { title: 'Stock physique', url: '/dashboard/depot-team/stock', icon: 'product', isActive: false, items: [] },
    { title: 'Bonbonnes vides', url: '/dashboard/depot-team/returns', icon: 'workspace', isActive: false, items: [] },
    { title: 'Clôture de shift', url: '/dashboard/depot-team/closing', icon: 'dashboard', isActive: false, items: [] }
  ] },
];
