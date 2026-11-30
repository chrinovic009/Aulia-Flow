/**
 * Plan comptable SYSCOHADA révisé (extrait des comptes usuels). Les écritures
 * manuelles peuvent utiliser tout compte à 2–8 chiffres ; ce plan sert aux libellés
 * et à la comptabilisation automatique.
 */
export const ACCOUNT_CLASSES: Record<string, string> = {
  '1': 'Comptes de ressources durables',
  '2': 'Comptes d’actif immobilisé',
  '3': 'Comptes de stocks',
  '4': 'Comptes de tiers',
  '5': 'Comptes de trésorerie',
  '6': 'Comptes de charges des activités ordinaires',
  '7': 'Comptes de produits des activités ordinaires',
  '8': 'Comptes des autres charges et des autres produits'
};

export const ACCOUNTS: Record<string, string> = {
  '101': 'Capital social',
  '111': 'Réserve légale',
  '121': 'Report à nouveau créditeur',
  '129': 'Report à nouveau débiteur',
  '131': 'Résultat net : bénéfice',
  '139': 'Résultat net : perte',
  '162': 'Emprunts auprès des établissements de crédit',
  '211': 'Frais de développement',
  '213': 'Logiciels et sites internet',
  '221': 'Terrains',
  '231': 'Bâtiments industriels, agricoles, administratifs et commerciaux',
  '241': 'Matériel et outillage industriel et commercial',
  '244': 'Matériel et mobilier de bureau',
  '245': 'Matériel de transport',
  '281': 'Amortissements des immobilisations incorporelles',
  '284': 'Amortissements du matériel',
  '311': 'Marchandises',
  '321': 'Matières premières',
  '361': 'Produits finis',
  '401': 'Fournisseurs, dettes en compte',
  '409': 'Fournisseurs débiteurs (avances versées)',
  '411': 'Clients',
  '419': 'Clients créditeurs (avances reçues)',
  '421': 'Personnel, avances et acomptes',
  '422': 'Personnel, rémunérations dues',
  '431': 'Sécurité sociale (CNSS)',
  '438': 'Autres organismes sociaux (INPP, ONEM)',
  '441': 'État, impôt sur les bénéfices',
  '4431': 'État, TVA facturée sur ventes',
  '4452': 'État, TVA récupérable sur achats',
  '4441': 'État, TVA due',
  '447': 'État, impôts retenus à la source (IPR)',
  '471': 'Débiteurs et créditeurs divers',
  '521': 'Banques',
  '552': 'Monnaie électronique (mobile money)',
  '571': 'Caisse',
  '585': 'Virements de fonds',
  '601': 'Achats de marchandises',
  '602': 'Achats de matières premières et fournitures liées',
  '604': 'Achats stockés de matières et fournitures consommables',
  '605': 'Autres achats (eau, électricité, carburant, fournitures)',
  '6031': 'Variation des stocks de marchandises',
  '611': 'Transports sur achats',
  '612': 'Transports sur ventes',
  '622': 'Locations et charges locatives',
  '624': 'Entretien, réparations et maintenance',
  '625': 'Primes d’assurance',
  '627': 'Publicité, publications, relations publiques',
  '628': 'Frais de télécommunications',
  '631': 'Frais bancaires',
  '632': 'Rémunérations d’intermédiaires et de conseils',
  '638': 'Autres charges externes',
  '641': 'Impôts et taxes directs',
  '658': 'Charges diverses',
  '661': 'Rémunérations directes versées au personnel national',
  '664': 'Charges sociales',
  '671': 'Intérêts des emprunts',
  '681': 'Dotations aux amortissements d’exploitation',
  '701': 'Ventes de marchandises',
  '702': 'Ventes de produits finis',
  '706': 'Services vendus',
  '707': 'Produits accessoires',
  '758': 'Produits divers',
  '771': 'Intérêts de prêts',
  '811': 'Valeurs comptables des cessions d’immobilisations',
  '821': 'Produits des cessions d’immobilisations',
  '891': 'Impôts sur les bénéfices de l’exercice'
};

export function accountLabel(code: string) {
  if (ACCOUNTS[code]) return ACCOUNTS[code];
  for (let length = code.length - 1; length >= 2; length -= 1) {
    const parent = ACCOUNTS[code.slice(0, length)];
    if (parent) return parent;
  }
  return ACCOUNT_CLASSES[code[0]] ?? 'Compte';
}

export function isValidAccountCode(code: string) {
  return /^[1-8]\d{1,7}$/.test(code);
}

/** Compte de charge d'une dépense d'après sa catégorie (texte libre). */
export function expenseAccount(category: string): string {
  const c = category
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  const rules: [RegExp, string][] = [
    [/achat.*(marchandise|fournisseur)|marchandise/, '601'],
    [/matiere|intrant|emballage|preforme|bouchon/, '602'],
    [/carburant|gasoil|essence|electricite|eau|fourniture|snel|regideso/, '605'],
    [/transport|livraison|fret/, '612'],
    [/loyer|location|bail/, '622'],
    [/entretien|reparation|maintenance|piece/, '624'],
    [/assurance/, '625'],
    [/publicite|marketing|communication|campagne/, '627'],
    [/telephone|internet|credit|telecom|airtime/, '628'],
    [/banque|bancaire|frais de transfert/, '631'],
    [/honoraire|conseil|avocat|comptable|consultant/, '632'],
    [/impot|taxe|patente|vignette/, '641'],
    [/salaire|prime|personnel/, '661'],
    [/interet/, '671']
  ];
  return rules.find(([pattern]) => pattern.test(c))?.[1] ?? '638';
}

/** Compte de trésorerie d'un mode de paiement. */
export function treasuryAccount(mode: string): string {
  if (mode === 'BANK_TRANSFER') return '521';
  if (mode === 'MPESA' || mode === 'ORANGE_MONEY' || mode === 'AIRTEL_MONEY') return '552';
  return '571';
}
