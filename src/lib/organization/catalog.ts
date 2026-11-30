/**
 * Catalogue des secteurs, modules et vocabulaires d'Aulia Flow.
 *
 * Aulia Flow sert toute entreprise, de la PME au grand groupe, de la mine au
 * commerce. Chaque entreprise active les modules dont elle a besoin et parle
 * avec ses propres mots ; le reste de l'application lit ce catalogue au lieu de
 * supposer une usine.
 *
 * Ce fichier ne dépend ni de Prisma ni de Next.js : il est partagé entre le
 * serveur, le client et les tests.
 */

export const MODULE_KEYS = [
  'production',
  'quality',
  'maintenance',
  'inventory',
  'sales',
  'finance',
  'logistics',
  'consignment',
  'marketing',
  'teams',
  'purchasing',
  'registers',
  'accounting',
  'hr',
  'pos',
  'anima'
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export const MODULES: Record<ModuleKey, { label: string; description: string; requires?: ModuleKey[] }> = {
  production: {
    label: 'Production / exploitation',
    description: 'Lots produits ou extraits, consommation d’intrants, objectifs et rendement.',
    requires: ['inventory']
  },
  quality: {
    label: 'Qualité',
    description: 'Contrôles et analyses avec paramètres libres (pH, teneur, humidité, température…).'
  },
  maintenance: {
    label: 'Équipements & maintenance',
    description: 'Arrêts, pannes et temps d’indisponibilité des lignes, machines ou engins.'
  },
  inventory: {
    label: 'Stocks & dépôts',
    description: 'Mouvements, réceptions, inventaires physiques et seuils d’alerte.'
  },
  sales: {
    label: 'Ventes & clients',
    description: 'Clients, tarifs et commandes ; avec les stocks, bons de sortie et livraisons.'
  },
  finance: {
    label: 'Finance & trésorerie',
    description: 'Encaissements (espèces, banque, mobile money), créances, dépenses et clôtures de caisse.'
  },
  logistics: {
    label: 'Logistique & livraisons',
    description: 'Expéditions, véhicules, transferts entre sites.',
    requires: ['inventory']
  },
  consignment: {
    label: 'Emballages consignés',
    description: 'Contenants réutilisables en circulation chez les clients (bonbonnes, fûts, casiers, bouteilles de gaz…).',
    requires: ['sales', 'inventory']
  },
  marketing: {
    label: 'Marketing & zones',
    description: 'Campagnes, zones de vente et analyses commerciales.',
    requires: ['sales']
  },
  teams: {
    label: 'Équipes & présences',
    description: 'Postes, équipes et pointage.'
  },
  purchasing: {
    label: 'Fournisseurs & achats',
    description: 'Fournisseurs, bons de commande, réceptions et paiements fournisseurs.'
  },
  registers: {
    label: 'Registres sur mesure',
    description: 'Vos propres fiches et champs : patients, élèves, chambres, biens, contrats, dossiers… pour toute activité.'
  },
  accounting: {
    label: 'Comptabilité OHADA',
    description: 'Plan SYSCOHADA, journaux, grand livre, balance, bilan, compte de résultat et TVA, alimentés automatiquement.'
  },
  hr: {
    label: 'RH & paie',
    description: 'Employés, présences, congés, paie (CNSS, IPR, INPP, ONEM) et bulletins.'
  },
  pos: {
    label: 'Caisse & points de vente',
    description: 'Vente au comptoir rapide, ticket de caisse, plusieurs points de vente, même hors ligne.',
    requires: ['sales']
  },
  anima: {
    label: 'ANIMA — assistante d’intelligence',
    description:
      'Questions et demandes en langage courant, à l’écrit ou à la voix, limitées au rôle de chacun ; toute saisie préparée par ANIMA attend la confirmation de la personne. Les questions et les chiffres utiles à la réponse sont traités par le moteur de langage d’ANIMA.'
  }
};

export const SECTOR_KEYS = [
  'MANUFACTURING',
  'MINING',
  'TRADE',
  'DISTRIBUTION',
  'AGRICULTURE',
  'CONSTRUCTION',
  'SERVICES',
  'HEALTH',
  'EDUCATION',
  'HOSPITALITY',
  'REAL_ESTATE',
  'TRANSPORT',
  'NGO',
  'FINANCIAL_SERVICES',
  'PUBLIC_SECTOR',
  'OTHER'
] as const;
export type SectorKey = (typeof SECTOR_KEYS)[number];

export const SIZE_LABELS = {
  MICRO: 'Très petite entreprise',
  SME: 'PME',
  MID: 'Entreprise de taille intermédiaire',
  LARGE: 'Grande entreprise'
} as const;
export type SizeKey = keyof typeof SIZE_LABELS;

/** Termes métier affichés dans l'interface. */
export type Vocabulary = {
  site: string;
  operations: string;
  operationsTeam: string;
  lot: string;
  lots: string;
  line: string;
  product: string;
  products: string;
  finishedGoods: string;
  material: string;
  materials: string;
  depot: string;
  container: string;
  containers: string;
  customer: string;
  customers: string;
  salesTeam: string;
  qualityCheck: string;
};
export const VOCABULARY_KEYS = [
  'site',
  'operations',
  'operationsTeam',
  'lot',
  'lots',
  'line',
  'product',
  'products',
  'finishedGoods',
  'material',
  'materials',
  'depot',
  'container',
  'containers',
  'customer',
  'customers',
  'salesTeam',
  'qualityCheck'
] as const satisfies readonly (keyof Vocabulary)[];

export const VOCABULARY_LABELS: Record<keyof Vocabulary, string> = {
  site: 'Lieu d’activité (usine, mine, magasin…)',
  operations: 'Activité principale',
  operationsTeam: 'Équipe d’exploitation',
  lot: 'Unité de production (singulier)',
  lots: 'Unités de production (pluriel)',
  line: 'Ligne, site ou poste',
  product: 'Produit (singulier)',
  products: 'Produits (pluriel)',
  finishedGoods: 'Stock vendable',
  material: 'Intrant (singulier)',
  materials: 'Intrants (pluriel)',
  depot: 'Lieu de stockage',
  container: 'Emballage consigné (singulier)',
  containers: 'Emballages consignés (pluriel)',
  customer: 'Client (singulier)',
  customers: 'Clients (pluriel)',
  salesTeam: 'Équipe commerciale',
  qualityCheck: 'Contrôle qualité'
};

const BASE_VOCABULARY: Vocabulary = {
  site: 'entreprise',
  operations: 'Opérations',
  operationsTeam: 'Opérations',
  lot: 'Lot',
  lots: 'Lots',
  line: 'Poste',
  product: 'Article',
  products: 'Articles',
  finishedGoods: 'Stock vendable',
  material: 'Intrant',
  materials: 'Intrants',
  depot: 'Dépôt',
  container: 'Emballage consigné',
  containers: 'Emballages consignés',
  customer: 'Client',
  customers: 'Clients',
  salesTeam: 'Commercial',
  qualityCheck: 'Contrôle qualité'
};

type SectorPreset = {
  label: string;
  description: string;
  modules: ModuleKey[];
  vocabulary: Partial<Vocabulary>;
};

export const SECTORS: Record<SectorKey, SectorPreset> = {
  MANUFACTURING: {
    label: 'Industrie & transformation',
    description: 'Usines, eau et boissons, agro-alimentaire, plasturgie, cimenterie…',
    modules: ['production', 'quality', 'maintenance', 'inventory', 'sales', 'finance', 'logistics', 'marketing', 'teams', 'purchasing', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'usine',
      operations: 'Production',
      operationsTeam: 'Production',
      lot: 'Lot de production',
      lots: 'Lots de production',
      line: 'Ligne',
      product: 'Produit',
      products: 'Produits',
      finishedGoods: 'Produits finis',
      materials: 'Intrants & matières premières',
      salesTeam: 'Marketing'
    }
  },
  MINING: {
    label: 'Mines & carrières',
    description: 'Extraction, traitement, concentrés, carrières et sous-traitance minière.',
    modules: ['production', 'quality', 'maintenance', 'inventory', 'sales', 'finance', 'logistics', 'teams', 'purchasing', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'mine',
      operations: 'Extraction',
      operationsTeam: 'Exploitation',
      lot: 'Lot de minerai',
      lots: 'Lots de minerai',
      line: 'Site / fosse',
      product: 'Minerai',
      products: 'Minerais & concentrés',
      finishedGoods: 'Stock de minerai',
      material: 'Consommable',
      materials: 'Consommables (carburant, explosifs, réactifs…)',
      depot: 'Parc à minerai',
      qualityCheck: 'Analyse de teneur'
    }
  },
  TRADE: {
    label: 'Commerce de détail',
    description: 'Boutiques, supermarchés, quincailleries, pharmacies, points de vente.',
    modules: ['inventory', 'sales', 'finance', 'marketing', 'teams', 'purchasing', 'registers', 'accounting', 'hr', 'pos'],
    vocabulary: {
      site: 'magasin',
      depot: 'Magasin',
      finishedGoods: 'Marchandises en stock',
      material: 'Fourniture',
      materials: 'Fournitures'
    }
  },
  DISTRIBUTION: {
    label: 'Distribution & négoce',
    description: 'Grossistes, importateurs, dépôts de boissons, réseaux de distribution.',
    modules: ['inventory', 'sales', 'finance', 'logistics', 'consignment', 'marketing', 'teams', 'purchasing', 'registers', 'accounting', 'hr', 'pos'],
    vocabulary: {
      site: 'entrepôt',
      depot: 'Entrepôt',
      finishedGoods: 'Marchandises en stock'
    }
  },
  AGRICULTURE: {
    label: 'Agriculture & élevage',
    description: 'Exploitations agricoles, élevages, coopératives, transformation primaire.',
    modules: ['production', 'quality', 'inventory', 'sales', 'finance', 'logistics', 'teams', 'purchasing', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'exploitation',
      operations: 'Récoltes',
      operationsTeam: 'Exploitation',
      lot: 'Lot de récolte',
      lots: 'Lots de récolte',
      line: 'Parcelle',
      product: 'Produit agricole',
      products: 'Produits agricoles',
      finishedGoods: 'Récoltes en stock',
      material: 'Intrant agricole',
      materials: 'Intrants agricoles (semences, engrais…)',
      depot: 'Magasin'
    }
  },
  CONSTRUCTION: {
    label: 'BTP & construction',
    description: 'Chantiers, préfabrication, location d’engins.',
    modules: ['production', 'maintenance', 'inventory', 'finance', 'logistics', 'teams', 'purchasing', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'chantier',
      operations: 'Chantiers',
      operationsTeam: 'Chantier',
      lot: 'Ouvrage',
      lots: 'Ouvrages',
      line: 'Chantier',
      product: 'Ouvrage',
      products: 'Ouvrages & prestations',
      finishedGoods: 'Ouvrages livrables',
      material: 'Matériau',
      materials: 'Matériaux',
      depot: 'Magasin chantier'
    }
  },
  SERVICES: {
    label: 'Services',
    description: 'Prestataires, cabinets, transport, hôtellerie, maintenance, sécurité.',
    modules: ['sales', 'finance', 'teams', 'purchasing', 'registers', 'accounting', 'hr'],
    vocabulary: {
      product: 'Prestation',
      products: 'Prestations',
      finishedGoods: 'Catalogue de prestations',
      material: 'Fourniture',
      materials: 'Fournitures'
    }
  },
  HEALTH: {
    label: 'Santé',
    description: 'Hôpitaux, cliniques, centres de santé, pharmacies, laboratoires.',
    modules: ['inventory', 'sales', 'finance', 'purchasing', 'teams', 'registers', 'accounting', 'hr', 'pos'],
    vocabulary: {
      site: 'établissement',
      customer: 'Patient',
      customers: 'Patients',
      product: 'Acte ou produit',
      products: 'Actes & produits',
      finishedGoods: 'Pharmacie & consommables',
      material: 'Consommable médical',
      materials: 'Consommables médicaux',
      depot: 'Pharmacie',
      salesTeam: 'Accueil & facturation',
      operationsTeam: 'Soins'
    }
  },
  EDUCATION: {
    label: 'Éducation & formation',
    description: 'Écoles, universités, centres de formation.',
    modules: ['sales', 'finance', 'purchasing', 'teams', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'établissement',
      customer: 'Élève',
      customers: 'Élèves',
      product: 'Frais',
      products: 'Frais & formations',
      finishedGoods: 'Catalogue des frais',
      material: 'Fourniture',
      materials: 'Fournitures scolaires',
      salesTeam: 'Scolarité'
    }
  },
  HOSPITALITY: {
    label: 'Hôtellerie & restauration',
    description: 'Hôtels, restaurants, traiteurs, lieux d’événements.',
    modules: ['inventory', 'sales', 'finance', 'purchasing', 'teams', 'registers', 'accounting', 'hr', 'pos'],
    vocabulary: {
      site: 'établissement',
      customer: 'Client',
      product: 'Prestation',
      products: 'Chambres, plats & prestations',
      finishedGoods: 'Stock (bar, cuisine, économat)',
      material: 'Denrée',
      materials: 'Denrées & fournitures',
      depot: 'Économat',
      salesTeam: 'Réception'
    }
  },
  REAL_ESTATE: {
    label: 'Immobilier',
    description: 'Agences, gestion locative, promoteurs.',
    modules: ['sales', 'finance', 'purchasing', 'registers', 'accounting', 'hr'],
    vocabulary: {
      customer: 'Locataire ou acquéreur',
      customers: 'Locataires & acquéreurs',
      product: 'Bien',
      products: 'Biens & loyers',
      finishedGoods: 'Biens disponibles',
      salesTeam: 'Gestion locative'
    }
  },
  TRANSPORT: {
    label: 'Transport & logistique',
    description: 'Transporteurs, messagerie, transitaires, agences de voyage.',
    modules: ['sales', 'finance', 'maintenance', 'logistics', 'inventory', 'purchasing', 'teams', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'agence',
      product: 'Trajet ou service',
      products: 'Trajets & services',
      line: 'Véhicule',
      finishedGoods: 'Pièces & carburant',
      material: 'Pièce ou carburant',
      materials: 'Pièces & carburant',
      depot: 'Garage'
    }
  },
  NGO: {
    label: 'ONG & associations',
    description: 'Associations, fondations, églises, projets de développement.',
    modules: ['finance', 'purchasing', 'inventory', 'teams', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'organisation',
      customer: 'Bénéficiaire ou donateur',
      customers: 'Bénéficiaires & donateurs',
      product: 'Article',
      products: 'Articles distribués',
      finishedGoods: 'Stock à distribuer',
      material: 'Fourniture',
      materials: 'Fournitures'
    }
  },
  FINANCIAL_SERVICES: {
    label: 'Services financiers',
    description: 'Microfinance, coopératives d’épargne, assurances, bureaux de change.',
    modules: ['sales', 'finance', 'teams', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'agence',
      customer: 'Membre ou client',
      customers: 'Membres & clients',
      product: 'Produit financier',
      products: 'Produits financiers',
      salesTeam: 'Clientèle'
    }
  },
  PUBLIC_SECTOR: {
    label: 'Administration & secteur public',
    description: 'Services publics, mairies, régies, entreprises publiques.',
    modules: ['finance', 'purchasing', 'inventory', 'teams', 'registers', 'accounting', 'hr'],
    vocabulary: {
      site: 'service',
      customer: 'Usager',
      customers: 'Usagers',
      product: 'Service',
      products: 'Services & redevances',
      material: 'Fourniture',
      materials: 'Fournitures'
    }
  },
  OTHER: {
    label: 'Autre activité',
    description: 'Configuration libre : activez seulement les modules utiles.',
    modules: ['inventory', 'sales', 'finance', 'teams', 'registers', 'accounting', 'hr'],
    vocabulary: {}
  }
};

/** Ajoute les modules requis par ceux qui sont activés et retire les clés inconnues. */
export function normalizeModules(modules: readonly string[]): ModuleKey[] {
  const enabled = new Set<ModuleKey>(modules.filter((key): key is ModuleKey => (MODULE_KEYS as readonly string[]).includes(key)));
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of Array.from(enabled)) {
      for (const required of MODULES[key].requires ?? []) {
        if (!enabled.has(required)) {
          enabled.add(required);
          changed = true;
        }
      }
    }
  }
  return MODULE_KEYS.filter((key) => enabled.has(key));
}

export function resolveVocabulary(sector: SectorKey, overrides: unknown): Vocabulary {
  const custom: Partial<Vocabulary> = {};
  if (overrides && typeof overrides === 'object') {
    for (const key of VOCABULARY_KEYS) {
      const value = (overrides as Record<string, unknown>)[key];
      if (typeof value === 'string' && value.trim()) custom[key] = value.trim().slice(0, 80);
    }
  }
  return { ...BASE_VOCABULARY, ...SECTORS[sector].vocabulary, ...custom };
}

/** Met une majuscule au début d'un terme, pour les titres. */
export const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export const CURRENCIES = {
  CDF: { label: 'Franc congolais', symbol: 'FC', decimals: 0 },
  USD: { label: 'Dollar américain', symbol: '$', decimals: 2 },
  EUR: { label: 'Euro', symbol: '€', decimals: 2 },
  XAF: { label: 'Franc CFA (CEMAC)', symbol: 'FCFA', decimals: 0 },
  ZAR: { label: 'Rand sud-africain', symbol: 'R', decimals: 2 }
} as const;
export type CurrencyKey = keyof typeof CURRENCIES;

export function formatMoney(amount: number, currency: CurrencyKey): string {
  const { symbol, decimals } = CURRENCIES[currency];
  const value = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(amount);
  return currency === 'USD' ? `${symbol}${value}` : `${value} ${symbol}`;
}

/** Rôles du catalogue commun et module dont chacun dépend. */
export const ROLE_MODULE: Record<string, ModuleKey | null> = {
  AULIA: null,
  DG: null,
  MANAGER: null,
  FINANCE: 'finance',
  LOGISTICS: 'logistics',
  PRODUCTION: 'production',
  MARKETING: 'sales',
  DEPOT: 'inventory'
};

export function roleLabel(role: string, vocabulary: Vocabulary): string {
  return (
    {
      AULIA: 'Équipe AULIA',
      DG: 'Direction générale',
      MANAGER: 'Manager',
      FINANCE: 'Finance',
      LOGISTICS: 'Logistique',
      PRODUCTION: vocabulary.operationsTeam,
      MARKETING: vocabulary.salesTeam,
      DEPOT: vocabulary.depot
    }[role] ?? role
  );
}

/** Profil complet d'une entreprise, tel qu'il est utilisé par l'interface. */
export type OrganizationProfile = {
  id: string;
  name: string;
  sector: SectorKey;
  size: SizeKey;
  modules: ModuleKey[];
  currency: CurrencyKey;
  vocabulary: Vocabulary;
};

export function buildOrganizationProfile(org: {
  id: string;
  name: string;
  sector: string;
  size: string;
  modules: string[];
  baseCurrency: string;
  vocabulary: unknown;
}): OrganizationProfile {
  const sector = ((SECTOR_KEYS as readonly string[]).includes(org.sector) ? org.sector : 'OTHER') as SectorKey;
  return {
    id: org.id,
    name: org.name,
    sector,
    size: (org.size in SIZE_LABELS ? org.size : 'SME') as SizeKey,
    modules: normalizeModules(org.modules),
    currency: (org.baseCurrency in CURRENCIES ? org.baseCurrency : 'CDF') as CurrencyKey,
    vocabulary: resolveVocabulary(sector, org.vocabulary)
  };
}

export const hasModule = (profile: Pick<OrganizationProfile, 'modules'>, key: ModuleKey) => profile.modules.includes(key);
