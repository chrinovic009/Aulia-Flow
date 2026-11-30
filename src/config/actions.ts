/**
 * Actions sensibles qu'un rôle personnalisé peut limiter, au-delà des pages.
 * Sans limitation, un rôle peut faire toutes les actions de ses pages.
 */
export const ACTIONS = {
  'pos.sell': { group: 'Caisse', label: 'Vendre au comptoir' },
  'pos.refund': { group: 'Caisse', label: 'Annuler ou rembourser un ticket' },
  'pos.close': { group: 'Caisse', label: 'Clôturer la caisse' },
  'invoices.create': { group: 'Facturation', label: 'Créer une facture' },
  'payments.create': { group: 'Facturation', label: 'Enregistrer un encaissement' },
  'expenses.create': { group: 'Dépenses', label: 'Enregistrer une dépense' },
  'purchases.order': { group: 'Achats', label: 'Passer une commande fournisseur' },
  'purchases.receive': { group: 'Achats', label: 'Réceptionner une commande' },
  'purchases.pay': { group: 'Achats', label: 'Régler un fournisseur' },
  'purchases.cancel': { group: 'Achats', label: 'Annuler une commande' },
  'suppliers.manage': { group: 'Achats', label: 'Créer ou modifier un fournisseur' },
  'stock.transfer': { group: 'Stock', label: 'Transférer du stock entre sites' },
  'hr.employees': { group: 'RH', label: 'Créer ou modifier un employé' },
  'hr.time': { group: 'RH', label: 'Saisir le pointage' },
  'hr.leaves': { group: 'RH', label: 'Accorder ou refuser un congé' },
  'hr.advances': { group: 'Paie', label: 'Verser une avance sur salaire' },
  'payroll.compute': { group: 'Paie', label: 'Calculer la paie' },
  'payroll.validate': { group: 'Paie', label: 'Valider ou payer la paie' },
  'accounting.entries': { group: 'Comptabilité', label: 'Passer une écriture manuelle' },
  'accounting.assets': { group: 'Comptabilité', label: 'Enregistrer une immobilisation' },
  'registers.edit': { group: 'Registres', label: 'Créer, modifier ou supprimer une fiche' }
} as const;

export type ActionKey = keyof typeof ACTIONS;
export const ACTION_KEYS = Object.keys(ACTIONS) as ActionKey[];

export function sanitizeActions(actions: readonly string[]): ActionKey[] {
  return [...new Set(actions.filter((a): a is ActionKey => a in ACTIONS))];
}

/** Une action est-elle permise ? `allowed` null = pas de limitation. */
export function actionAllowed(allowed: readonly string[] | null, action: ActionKey | undefined) {
  return !action || allowed === null || allowed.includes(action);
}
