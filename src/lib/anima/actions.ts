/**
 * ANIMA dans Aulia Flow — actions que la personne peut demander (module pur, testé).
 *
 * Principe : ANIMA ne fait jamais une écriture elle-même. Elle prépare une proposition
 * (formulaire pré-rempli, références retrouvées par leur nom) ; la personne la relit et
 * clique « Confirmer » ; c'est alors son navigateur qui appelle la même route d'Aulia Flow
 * que le formulaire habituel, avec sa propre session. Les droits, contrôles métier,
 * journaux et protections contre les doublons restent donc exactement ceux de l'application.
 */
import type { ModuleKey } from '@/lib/organization/catalog';
import type { AnimaRole } from './scope';

export type RefKind = 'product' | 'material' | 'customer' | 'shipment' | 'invoice' | 'supplyRequest' | 'notification' | 'supplier';
export type FieldKind = 'text' | 'longtext' | 'int' | 'number' | 'money' | 'date' | 'datetime' | 'bool' | 'enum' | 'quality' | RefKind;

export type ActionField = {
  /** clé envoyée à la route d'Aulia Flow */
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  options?: Record<string, string>;
  help?: string;
};

export type ActionDef = {
  label: string;
  kind: 'creer' | 'modifier' | 'supprimer' | 'decider';
  roles: readonly AnimaRole[];
  anyModule: readonly ModuleKey[];
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** `{id}` est remplacé par la cible résolue */
  path: string;
  /** objet visé (modification, suppression, décision) */
  target?: RefKind | 'registerEntry';
  fields: ActionField[];
  /** page à rafraîchir / à ouvrir après l'action */
  page?: string;
};

const MODES = { CASH: 'Espèces', BANK_TRANSFER: 'Banque', MPESA: 'M-Pesa', ORANGE_MONEY: 'Orange Money', AIRTEL_MONEY: 'Airtel Money' };
const ALL: readonly AnimaRole[] = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'];
const PURCHASING: readonly AnimaRole[] = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS'];
const entry = (name: string) => `/api/entries/${name}`;

export const ACTIONS = {
  // ── Manager ──
  objectif_production: {
    label: 'Fixer un objectif de production', kind: 'creer', roles: ['MANAGER'], anyModule: ['production'], method: 'POST', path: entry('production-target'),
    fields: [
      { key: 'businessDate', label: 'Jour', kind: 'date', required: true },
      { key: 'productId', label: 'Référence', kind: 'product', required: true },
      { key: 'quantity', label: 'Quantité visée', kind: 'int', required: true },
      { key: 'lineName', label: 'Ligne', kind: 'text' },
      { key: 'shiftName', label: 'Équipe / poste', kind: 'text' }
    ]
  },
  planifier_equipe: {
    label: 'Planifier un poste d’équipe', kind: 'creer', roles: ['MANAGER'], anyModule: ['teams'], method: 'POST', path: entry('team-shift'),
    fields: [
      { key: 'name', label: 'Poste', kind: 'text', required: true },
      { key: 'employee', label: 'Personne', kind: 'text', required: true },
      { key: 'startsAt', label: 'Début', kind: 'datetime', required: true },
      { key: 'endsAt', label: 'Fin', kind: 'datetime', required: true },
      { key: 'lineName', label: 'Ligne', kind: 'text' },
      { key: 'assignment', label: 'Affectation', kind: 'text' }
    ]
  },
  approuver_sortie_manager: {
    label: 'Approuver un bon de sortie (Manager)', kind: 'decider', roles: ['MANAGER'], anyModule: ['sales'], method: 'POST', path: entry('manager-shipment-approval'),
    fields: [
      { key: 'shipmentId', label: 'Bon de sortie', kind: 'shipment', required: true },
      { key: 'reason', label: 'Motif', kind: 'text', required: true, help: '5 caractères au moins' }
    ]
  },
  cloture_journee: {
    label: 'Clôturer la journée', kind: 'decider', roles: ['MANAGER'], anyModule: [], method: 'POST', path: '/api/manager/daily-closure',
    fields: [
      { key: 'businessDate', label: 'Jour', kind: 'date', required: true },
      { key: 'justification', label: 'Justification', kind: 'longtext' }
    ]
  },
  creer_produit: {
    label: 'Créer une référence produit', kind: 'creer', roles: ['MANAGER'], anyModule: ['inventory', 'sales'], method: 'POST', path: '/api/products',
    fields: [
      { key: 'name', label: 'Nom', kind: 'text', required: true },
      { key: 'format', label: 'Format', kind: 'text', required: true },
      { key: 'unit', label: 'Unité', kind: 'text' },
      { key: 'minimumStock', label: 'Seuil d’alerte', kind: 'int' },
      { key: 'returnableContainer', label: 'Contenant consigné', kind: 'bool' }
    ]
  },
  modifier_produit: {
    label: 'Modifier une référence produit', kind: 'modifier', roles: ['MANAGER'], anyModule: ['inventory', 'sales'], method: 'PUT', path: '/api/products/{id}', target: 'product',
    fields: [
      { key: 'name', label: 'Nouveau nom', kind: 'text' },
      { key: 'format', label: 'Format', kind: 'text' },
      { key: 'unit', label: 'Unité', kind: 'text' },
      { key: 'minimumStock', label: 'Seuil d’alerte', kind: 'int' },
      { key: 'returnableContainer', label: 'Contenant consigné', kind: 'bool' },
      { key: 'active', label: 'Active', kind: 'bool' }
    ]
  },
  archiver_produit: {
    label: 'Archiver une référence produit', kind: 'supprimer', roles: ['MANAGER'], anyModule: ['inventory', 'sales'], method: 'DELETE', path: '/api/products/{id}', target: 'product', fields: []
  },
  creer_intrant: {
    label: 'Créer un intrant', kind: 'creer', roles: ['MANAGER'], anyModule: ['inventory', 'production'], method: 'POST', path: entry('material'),
    fields: [
      { key: 'name', label: 'Nom', kind: 'text', required: true },
      { key: 'category', label: 'Catégorie', kind: 'text', required: true },
      { key: 'unit', label: 'Unité', kind: 'text', required: true },
      { key: 'minimumStock', label: 'Seuil d’alerte', kind: 'number', required: true }
    ]
  },
  modifier_intrant: {
    label: 'Modifier un intrant', kind: 'modifier', roles: ['MANAGER'], anyModule: ['inventory', 'production'], method: 'PUT', path: '/api/materials/{id}', target: 'material',
    fields: [
      { key: 'name', label: 'Nouveau nom', kind: 'text' },
      { key: 'category', label: 'Catégorie', kind: 'text' },
      { key: 'unit', label: 'Unité', kind: 'text' },
      { key: 'minimumStock', label: 'Seuil d’alerte', kind: 'number' },
      { key: 'active', label: 'Actif', kind: 'bool' }
    ]
  },
  archiver_intrant: {
    label: 'Archiver un intrant', kind: 'supprimer', roles: ['MANAGER'], anyModule: ['inventory', 'production'], method: 'DELETE', path: '/api/materials/{id}', target: 'material', fields: []
  },
  // ── Clients, fournisseurs ──
  creer_client: {
    label: 'Créer une fiche client', kind: 'creer', roles: ['MANAGER', 'MARKETING', 'FINANCE'], anyModule: ['sales'], method: 'POST', path: '/api/marketing/customers',
    fields: [
      { key: 'name', label: 'Nom', kind: 'text', required: true },
      { key: 'category', label: 'Catégorie', kind: 'text', required: true, help: 'ex. grossiste, détaillant, institution' },
      { key: 'phone', label: 'Téléphone', kind: 'text' },
      { key: 'email', label: 'E-mail', kind: 'text' },
      { key: 'address', label: 'Adresse', kind: 'text' },
      { key: 'zone', label: 'Zone', kind: 'text' },
      { key: 'creditLimit', label: 'Plafond de crédit', kind: 'money' }
    ]
  },
  creer_fournisseur: {
    label: 'Créer un fournisseur', kind: 'creer', roles: PURCHASING, anyModule: ['purchasing'], method: 'POST', path: '/api/purchasing/suppliers',
    fields: [
      { key: 'name', label: 'Nom', kind: 'text', required: true },
      { key: 'category', label: 'Catégorie', kind: 'text' },
      { key: 'phone', label: 'Téléphone', kind: 'text' },
      { key: 'email', label: 'E-mail', kind: 'text' },
      { key: 'address', label: 'Adresse', kind: 'text' },
      { key: 'taxId', label: 'N° fiscal', kind: 'text' }
    ]
  },
  modifier_fournisseur: {
    label: 'Modifier un fournisseur', kind: 'modifier', roles: PURCHASING, anyModule: ['purchasing'], method: 'PATCH', path: '/api/purchasing/suppliers/{id}', target: 'supplier',
    fields: [
      { key: 'name', label: 'Nouveau nom', kind: 'text' },
      { key: 'category', label: 'Catégorie', kind: 'text' },
      { key: 'phone', label: 'Téléphone', kind: 'text' },
      { key: 'email', label: 'E-mail', kind: 'text' },
      { key: 'address', label: 'Adresse', kind: 'text' },
      { key: 'taxId', label: 'N° fiscal', kind: 'text' },
      { key: 'active', label: 'Actif', kind: 'bool' }
    ]
  },
  // ── Finance ──
  enregistrer_depense: {
    label: 'Enregistrer une dépense', kind: 'creer', roles: ['FINANCE'], anyModule: ['finance'], method: 'POST', path: entry('expense'),
    fields: [
      { key: 'category', label: 'Catégorie', kind: 'text', required: true },
      { key: 'description', label: 'Description', kind: 'text', required: true },
      { key: 'amount', label: 'Montant', kind: 'money', required: true },
      { key: 'spentAt', label: 'Date', kind: 'datetime', required: true },
      { key: 'supplier', label: 'Fournisseur', kind: 'text' },
      { key: 'invoiceRef', label: 'Réf. facture', kind: 'text' }
    ]
  },
  cloturer_caisse: {
    label: 'Clôturer une caisse', kind: 'creer', roles: ['FINANCE'], anyModule: ['finance'], method: 'POST', path: entry('cash-closure'),
    fields: [
      { key: 'businessDate', label: 'Jour', kind: 'date', required: true },
      { key: 'paymentMode', label: 'Caisse', kind: 'enum', required: true, options: MODES },
      { key: 'countedAmount', label: 'Montant compté', kind: 'money', required: true },
      { key: 'note', label: 'Note', kind: 'longtext' }
    ]
  },
  plafond_credit: {
    label: 'Modifier le plafond de crédit d’un client', kind: 'modifier', roles: ['FINANCE'], anyModule: ['sales'], method: 'POST', path: entry('customer-credit-limit'),
    fields: [
      { key: 'customerId', label: 'Client', kind: 'customer', required: true },
      { key: 'creditLimit', label: 'Nouveau plafond', kind: 'money', required: true }
    ]
  },
  encaisser: {
    label: 'Enregistrer un encaissement', kind: 'creer', roles: ['FINANCE'], anyModule: ['finance', 'sales'], method: 'POST', path: '/api/finance/payments',
    fields: [
      { key: 'customerId', label: 'Client', kind: 'customer', required: true },
      { key: 'amount', label: 'Montant', kind: 'money', required: true },
      { key: 'mode', label: 'Mode', kind: 'enum', required: true, options: MODES },
      { key: 'invoiceId', label: 'Facture', kind: 'invoice', help: 'numéro de facture' },
      { key: 'reference', label: 'Référence', kind: 'text' }
    ]
  },
  decision_finance: {
    label: 'Décider d’un bon de sortie (Finance)', kind: 'decider', roles: ['FINANCE'], anyModule: ['sales'], method: 'POST', path: '/api/finance/shipments/decision',
    fields: [
      { key: 'shipmentId', label: 'Bon de sortie', kind: 'shipment', required: true },
      { key: 'decision', label: 'Décision', kind: 'enum', required: true, options: { AUTHORIZE: 'Autoriser', CREDIT_AUTHORIZED: 'Autoriser à crédit', SCHEDULE: 'Programmer', REJECTED: 'Refuser' } },
      { key: 'scheduledFor', label: 'Programmé pour', kind: 'datetime' },
      { key: 'note', label: 'Note', kind: 'text' }
    ]
  },
  // ── Production ──
  saisir_lot: {
    label: 'Saisir un lot', kind: 'creer', roles: ['PRODUCTION'], anyModule: ['production'], method: 'POST', path: entry('production-lot'),
    fields: [
      { key: 'productId', label: 'Référence', kind: 'product', required: true },
      { key: 'lineName', label: 'Ligne', kind: 'text', required: true },
      { key: 'shiftName', label: 'Équipe / poste', kind: 'text', required: true },
      { key: 'quantity', label: 'Quantité produite', kind: 'int', required: true },
      { key: 'rejected', label: 'Rebuts', kind: 'int' },
      { key: 'startedAt', label: 'Début', kind: 'datetime', required: true },
      { key: 'materialId', label: 'Intrant consommé', kind: 'material' },
      { key: 'materialQuantity', label: 'Quantité d’intrant', kind: 'number' }
    ]
  },
  demander_intrant: {
    label: 'Demander un intrant au dépôt', kind: 'creer', roles: ['PRODUCTION'], anyModule: ['production'], method: 'POST', path: entry('supply-request'),
    fields: [
      { key: 'materialId', label: 'Intrant', kind: 'material', required: true },
      { key: 'quantity', label: 'Quantité', kind: 'number', required: true },
      { key: 'note', label: 'Note', kind: 'text' }
    ]
  },
  controle_qualite: {
    label: 'Enregistrer un contrôle qualité', kind: 'creer', roles: ['PRODUCTION'], anyModule: ['quality'], method: 'POST', path: entry('quality-check'),
    fields: [
      { key: 'subject', label: 'Objet contrôlé', kind: 'text', required: true },
      { key: 'parameters', label: 'Mesures', kind: 'quality', required: true, help: 'liste de {nom, valeur, unite?, min?, max?}' },
      { key: 'checkedAt', label: 'Date', kind: 'datetime' },
      { key: 'note', label: 'Note', kind: 'text' }
    ]
  },
  declarer_arret: {
    label: 'Déclarer un arrêt', kind: 'creer', roles: ['PRODUCTION'], anyModule: ['maintenance'], method: 'POST', path: entry('machine-downtime'),
    fields: [
      { key: 'lineName', label: 'Ligne / machine', kind: 'text', required: true },
      { key: 'reason', label: 'Motif', kind: 'text', required: true },
      { key: 'startedAt', label: 'Début', kind: 'datetime', required: true },
      { key: 'endedAt', label: 'Fin', kind: 'datetime' },
      { key: 'note', label: 'Note', kind: 'text' }
    ]
  },
  // ── Logistique ──
  reception_intrant: {
    label: 'Réceptionner un intrant', kind: 'creer', roles: ['LOGISTICS'], anyModule: ['inventory'], method: 'POST', path: entry('material-receipt'),
    fields: [
      { key: 'materialId', label: 'Intrant', kind: 'material', required: true },
      { key: 'quantity', label: 'Quantité', kind: 'number', required: true },
      { key: 'unitCostBase', label: 'Coût unitaire', kind: 'money', required: true },
      { key: 'supplier', label: 'Fournisseur', kind: 'text', required: true },
      { key: 'reference', label: 'Référence', kind: 'text' }
    ]
  },
  ajouter_vehicule: {
    label: 'Ajouter un véhicule', kind: 'creer', roles: ['LOGISTICS'], anyModule: ['logistics'], method: 'POST', path: entry('fleet-vehicle'),
    fields: [
      { key: 'plate', label: 'Immatriculation', kind: 'text', required: true },
      { key: 'driverName', label: 'Chauffeur', kind: 'text', required: true },
      { key: 'phone', label: 'Téléphone', kind: 'text' }
    ]
  },
  transfert_depot: {
    label: 'Planifier un transfert entre sites', kind: 'creer', roles: ['LOGISTICS'], anyModule: ['logistics'], method: 'POST', path: entry('depot-transfer'),
    fields: [
      { key: 'productId', label: 'Référence', kind: 'product', required: true },
      { key: 'quantity', label: 'Quantité', kind: 'int', required: true },
      { key: 'fromLocation', label: 'Depuis', kind: 'text', required: true },
      { key: 'toLocation', label: 'Vers', kind: 'text', required: true },
      { key: 'plannedAt', label: 'Prévu le', kind: 'datetime', required: true }
    ]
  },
  // ── Commercial ──
  fixer_tarif: {
    label: 'Fixer un tarif', kind: 'creer', roles: ['MARKETING'], anyModule: ['sales'], method: 'POST', path: entry('tariff'),
    fields: [
      { key: 'productId', label: 'Référence', kind: 'product', required: true },
      { key: 'customerType', label: 'Type de client', kind: 'text', required: true },
      { key: 'unitPrice', label: 'Prix unitaire', kind: 'money', required: true },
      { key: 'validFrom', label: 'Valable à partir du', kind: 'datetime', required: true },
      { key: 'validUntil', label: 'Jusqu’au', kind: 'datetime' },
      { key: 'containerMode', label: 'Mode', kind: 'enum', options: { PURCHASE: 'Achat', REFILL: 'Recharge' } },
      { key: 'customerId', label: 'Client particulier', kind: 'customer' }
    ]
  },
  creer_campagne: {
    label: 'Créer une campagne', kind: 'creer', roles: ['MARKETING'], anyModule: ['marketing'], method: 'POST', path: entry('campaign'),
    fields: [
      { key: 'name', label: 'Nom', kind: 'text', required: true },
      { key: 'startsAt', label: 'Début', kind: 'datetime', required: true },
      { key: 'endsAt', label: 'Fin', kind: 'datetime' },
      { key: 'zone', label: 'Zone', kind: 'text' },
      { key: 'budget', label: 'Budget', kind: 'money' },
      { key: 'targetQty', label: 'Objectif (quantité)', kind: 'int' }
    ]
  },
  // ── Dépôt ──
  entree_stock: {
    label: 'Enregistrer une entrée de stock (intrant)', kind: 'creer', roles: ['DEPOT'], anyModule: ['inventory'], method: 'POST', path: entry('depot-stock-entry'),
    fields: [
      { key: 'materialId', label: 'Intrant', kind: 'material', required: true },
      { key: 'quantity', label: 'Quantité', kind: 'number', required: true },
      { key: 'unitCostBase', label: 'Coût unitaire', kind: 'money' },
      { key: 'location', label: 'Emplacement', kind: 'text' },
      { key: 'note', label: 'Note', kind: 'text' }
    ]
  },
  inventaire: {
    label: 'Saisir un inventaire physique', kind: 'creer', roles: ['DEPOT'], anyModule: ['inventory'], method: 'POST', path: entry('inventory-count'),
    fields: [
      { key: 'productId', label: 'Produit fini', kind: 'product', help: 'un produit OU un intrant' },
      { key: 'materialId', label: 'Intrant', kind: 'material' },
      { key: 'physicalQty', label: 'Quantité comptée', kind: 'number', required: true },
      { key: 'damagedQty', label: 'Quantité abîmée', kind: 'number' },
      { key: 'businessDate', label: 'Jour', kind: 'date', required: true },
      { key: 'location', label: 'Emplacement', kind: 'text' },
      { key: 'note', label: 'Note', kind: 'text' }
    ]
  },
  retour_emballages: {
    label: 'Enregistrer un retour d’emballages', kind: 'creer', roles: ['DEPOT'], anyModule: ['consignment'], method: 'POST', path: entry('depot-return'),
    fields: [
      { key: 'customerId', label: 'Client', kind: 'customer', required: true },
      { key: 'containerProductId', label: 'Contenant', kind: 'product', required: true },
      { key: 'reusableQty', label: 'Réutilisables', kind: 'int', required: true },
      { key: 'damagedContainerQty', label: 'Endommagés', kind: 'int', required: true },
      { key: 'reference', label: 'Référence', kind: 'text' }
    ]
  },
  traiter_demande_intrant: {
    label: 'Traiter une demande d’intrant', kind: 'decider', roles: ['DEPOT'], anyModule: ['production'], method: 'POST', path: '/api/depot/supply-requests/{id}/decision', target: 'supplyRequest',
    fields: [{ key: 'decision', label: 'Décision', kind: 'enum', required: true, options: { FULFILL: 'Servir', REJECT: 'Refuser' } }]
  },
  // ── Tous ──
  marquer_notification_lue: {
    label: 'Marquer une notification comme lue', kind: 'modifier', roles: ALL, anyModule: [], method: 'PATCH', path: '/api/notifications/{id}', target: 'notification', fields: []
  },
  marquer_tout_lu: {
    label: 'Marquer toutes mes notifications comme lues', kind: 'modifier', roles: ALL, anyModule: [], method: 'PATCH', path: '/api/notifications', fields: []
  },
  // ── Registres sur mesure (droits vérifiés registre par registre) ──
  ajouter_fiche: {
    label: 'Ajouter une fiche dans un registre', kind: 'creer', roles: ALL, anyModule: ['registers'], method: 'POST', path: '/api/registers/{id}/entries',
    fields: []
  },
  modifier_fiche: {
    label: 'Modifier une fiche de registre', kind: 'modifier', roles: ALL, anyModule: ['registers'], method: 'PATCH', path: '/api/registers/entries/{id}', target: 'registerEntry', fields: []
  },
  supprimer_fiche: {
    label: 'Supprimer une fiche de registre', kind: 'supprimer', roles: ALL, anyModule: ['registers'], method: 'DELETE', path: '/api/registers/entries/{id}', target: 'registerEntry', fields: []
  }
} satisfies Record<string, ActionDef>;

export type ActionName = keyof typeof ACTIONS;
export const ACTION_NAMES = Object.keys(ACTIONS) as ActionName[];

/** Actions qu'une personne de ce rôle peut demander, selon les modules de l'entreprise. */
export function actionsFor(role: string, modules: readonly ModuleKey[]): ActionName[] {
  return ACTION_NAMES.filter((name) => {
    const def: ActionDef = ACTIONS[name];
    return (def.roles as readonly string[]).includes(role) && (!def.anyModule.length || def.anyModule.some((key) => modules.includes(key)));
  });
}

/** Routes qu'une proposition d'ANIMA peut appeler (vérifié aussi dans le navigateur). */
export const ACTION_PATH = /^\/api\/(entries\/[a-z-]+|products(\/[A-Za-z0-9_-]+)?|materials\/[A-Za-z0-9_-]+|marketing\/customers|purchasing\/suppliers(\/[A-Za-z0-9_-]+)?|finance\/payments|finance\/shipments\/decision|manager\/daily-closure|depot\/supply-requests\/[A-Za-z0-9_-]+\/decision|notifications(\/[A-Za-z0-9_-]+)?|registers\/([A-Za-z0-9_-]+\/entries|entries\/[A-Za-z0-9_-]+))$/;

/* ------------------------------------------------------------ valeurs */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Convertit une valeur donnée par le moteur de langage vers le format de la route ; null si invalide. */
export function coerce(kind: FieldKind, raw: unknown, options?: Record<string, string>, tzOffset = '+02:00'): unknown {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return undefined;
  switch (kind) {
    case 'int': {
      const n = Number(String(raw).replace(/\s/g, '').replace(',', '.'));
      return Number.isInteger(n) && n >= 0 ? n : null;
    }
    case 'number': {
      const n = Number(String(raw).replace(/\s/g, '').replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? n : null;
    }
    case 'money': {
      const n = Number(String(raw).replace(/[^\d.,-]/g, '').replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? String(Math.round(n * 100) / 100) : null;
    }
    case 'date': {
      const s = String(raw).trim();
      if (DATE.test(s)) return s;
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    }
    case 'datetime': {
      // heure locale de l'entreprise quand aucun fuseau n'est indiqué
      const s = String(raw).trim().replace(' ', 'T');
      const local = DATE.test(s) ? `${s}T08:00:00${tzOffset}` : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s) ? `${s}${s.length === 16 ? ':00' : ''}${tzOffset}` : s;
      const d = new Date(local);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    case 'bool':
      return raw === true || raw === 'true' || raw === 'oui' ? true : raw === false || raw === 'false' || raw === 'non' ? false : null;
    case 'enum': {
      const s = String(raw).trim();
      const hit = Object.entries(options ?? {}).find(([k, label]) => k.toLowerCase() === s.toLowerCase() || label.toLowerCase() === s.toLowerCase());
      return hit ? hit[0] : null;
    }
    case 'quality': {
      if (!Array.isArray(raw)) return null;
      const list = raw
        .map((p) => (p && typeof p === 'object' ? (p as Record<string, unknown>) : null))
        .filter((p): p is Record<string, unknown> => !!p)
        .map((p) => {
          const num = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Number(v));
          return { name: String(p.nom ?? p.name ?? '').trim(), value: Number(p.valeur ?? p.value), unit: p.unite ?? p.unit ? String(p.unite ?? p.unit) : undefined, min: num(p.min), max: num(p.max) };
        })
        .filter((p) => p.name && Number.isFinite(p.value));
      return list.length ? list : null;
    }
    case 'longtext':
      return String(raw).trim().slice(0, 1000);
    case 'text':
      return String(raw).trim().slice(0, 300);
    default:
      return String(raw).trim(); // référence : résolue ensuite par son nom
  }
}

/** Affichage lisible d'une valeur dans la carte de confirmation. */
export function display(kind: FieldKind, value: unknown, options?: Record<string, string>): string {
  if (value === undefined || value === null) return '—';
  if (kind === 'bool') return value ? 'oui' : 'non';
  if (kind === 'enum') return options?.[String(value)] ?? String(value);
  if (kind === 'datetime') return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Lubumbashi' }).format(new Date(String(value)));
  if (kind === 'date') return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
  if (kind === 'quality' && Array.isArray(value))
    return value.map((p: { name: string; value: number; unit?: string; min?: number; max?: number }) => `${p.name} ${p.value}${p.unit ? ` ${p.unit}` : ''}${p.min !== undefined || p.max !== undefined ? ` (${p.min ?? '…'}–${p.max ?? '…'})` : ''}`).join(' ; ');
  return String(value);
}
