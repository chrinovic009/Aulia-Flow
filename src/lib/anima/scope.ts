/**
 * ANIMA dans Aulia Flow — périmètre de l'agent (module pur, testé).
 *
 * ANIMA ne fait que ce qu'Aulia Flow sait faire pour l'entreprise : lire et chercher ses
 * données, expliquer les alertes et prévisions, guider vers les pages, et préparer les
 * saisies demandées (exécutées seulement après confirmation, voir actions.ts). Chaque outil
 * n'est proposé qu'aux rôles qui voient déjà ces données, et seulement si le module est actif.
 */
import type { ModuleKey } from '@/lib/organization/catalog';

export type AnimaRole = 'DG' | 'MANAGER' | 'FINANCE' | 'LOGISTICS' | 'PRODUCTION' | 'MARKETING' | 'DEPOT';
export const ANIMA_ROLES: readonly AnimaRole[] = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'];

export type ToolName =
  | 'alertes'
  | 'previsions_demande'
  | 'etat_stocks'
  | 'ventes_periode'
  | 'creances_clients'
  | 'tresorerie_periode'
  | 'operations_periode'
  | 'pages_utiles'
  | 'rechercher'
  | 'decrire_action'
  | 'proposer_action'
  | 'ouvrir_page';

type ToolRule = {
  roles: readonly AnimaRole[];
  /** Au moins un de ces modules doit être actif ; vide = toujours. */
  anyModule: readonly ModuleKey[];
  description: string;
  parameters: Record<string, unknown>;
};

const jours = { type: 'integer', minimum: 1, maximum: 365, description: 'Nombre de jours à analyser jusqu’à aujourd’hui (par défaut 30).' };

export const TOOL_RULES: Record<ToolName, ToolRule> = {
  alertes: {
    roles: ANIMA_ROLES,
    anyModule: [],
    description:
      'Alertes du moteur d’intelligence d’Aulia Flow pour ce rôle (ruptures, rebuts, arrêts, qualité, créances, caisse, dépenses, inventaires, clients qui décrochent), avec la recommandation et la page où agir, plus les limites de l’analyse.',
    parameters: {
      type: 'object',
      properties: {
        categorie: { type: 'string', enum: ['stock', 'demand', 'production', 'maintenance', 'quality', 'finance', 'sales'], description: 'Filtrer une catégorie (facultatif).' },
        gravite: { type: 'string', enum: ['critical', 'warning', 'info'], description: 'Filtrer une gravité (facultatif).' }
      }
    }
  },
  previsions_demande: {
    roles: ['DG', 'MANAGER', 'MARKETING', 'PRODUCTION', 'LOGISTICS'],
    anyModule: ['sales'],
    description: 'Prévision de la demande à 4 semaines par référence (historique hebdomadaire, tendance, stock et semaines de couverture).',
    parameters: { type: 'object', properties: { produit: { type: 'string', description: 'Nom ou partie du nom d’une référence (facultatif).' } } }
  },
  etat_stocks: {
    roles: ['DG', 'MANAGER', 'LOGISTICS', 'DEPOT', 'PRODUCTION', 'MARKETING'],
    anyModule: ['inventory'],
    description: 'Stock actuel des produits et intrants : quantité, seuil, consommation moyenne sur 28 jours et jours de couverture.',
    parameters: {
      type: 'object',
      properties: {
        recherche: { type: 'string', description: 'Nom ou partie du nom (facultatif).' },
        type: { type: 'string', enum: ['produits', 'intrants', 'tous'], description: 'Par défaut : tous.' },
        sous_seuil: { type: 'boolean', description: 'Seulement les références sous leur seuil ou à moins de 7 jours de couverture.' }
      }
    }
  },
  ventes_periode: {
    roles: ['DG', 'MANAGER', 'MARKETING', 'FINANCE', 'LOGISTICS'],
    anyModule: ['sales'],
    description: 'Ventes livrées sur une période : nombre de livraisons, quantités et montants par référence, meilleurs clients, commandes en cours par étape.',
    parameters: { type: 'object', properties: { jours } }
  },
  creances_clients: {
    roles: ['DG', 'MANAGER', 'FINANCE', 'MARKETING'],
    anyModule: ['finance', 'sales'],
    description: 'Créances clients ouvertes : solde, montant échu, retard maximal, encours au-delà du plafond de crédit.',
    parameters: { type: 'object', properties: { client: { type: 'string', description: 'Nom ou partie du nom d’un client (facultatif).' } } }
  },
  tresorerie_periode: {
    roles: ['DG', 'FINANCE'],
    anyModule: ['finance'],
    description: 'Trésorerie sur une période : encaissements par mode (espèces, banque, mobile money), dépenses par catégorie, solde net, écarts de caisse.',
    parameters: { type: 'object', properties: { jours } }
  },
  operations_periode: {
    roles: ['DG', 'MANAGER', 'PRODUCTION'],
    anyModule: ['production', 'maintenance', 'quality'],
    description: 'Opérations sur une période : production et rebuts par ligne, arrêts par ligne et par motif, contrôles qualité.',
    parameters: { type: 'object', properties: { jours } }
  },
  pages_utiles: {
    roles: ANIMA_ROLES,
    anyModule: [],
    description: 'Pages d’Aulia Flow accessibles à cet utilisateur, pour lui indiquer où faire une saisie ou une action.',
    parameters: { type: 'object', properties: {} }
  },
  rechercher: {
    roles: ANIMA_ROLES,
    anyModule: [],
    description:
      'Chercher dans la base de l’entreprise (selon le rôle) : produits, intrants, clients, fournisseurs, bons de sortie, factures, demandes d’intrants, notifications, registres sur mesure (sans « registre » : liste des registres et de leurs champs).',
    parameters: {
      type: 'object',
      properties: {
        quoi: { type: 'string', enum: ['produits', 'intrants', 'clients', 'fournisseurs', 'bons_de_sortie', 'factures', 'demandes_intrants', 'notifications', 'registres'] },
        texte: { type: 'string', description: 'Nom, numéro ou partie du titre (facultatif).' },
        registre: { type: 'string', description: 'Nom du registre (pour quoi = registres).' }
      },
      required: ['quoi']
    }
  },
  decrire_action: {
    roles: ANIMA_ROLES,
    anyModule: [],
    description: 'Champs d’une action (obligatoires, formats, choix possibles) avant de la proposer.',
    parameters: { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] }
  },
  proposer_action: {
    roles: ANIMA_ROLES,
    anyModule: [],
    description:
      'Préparer une action DEMANDÉE par l’utilisateur (ajout, modification, archivage/suppression, décision). Rien n’est exécuté : l’utilisateur voit un récapitulatif et confirme lui-même. Les références (produit, client, intrant, bon, facture…) se donnent par leur nom.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string' },
        cible: { type: 'string', description: 'Nom de l’objet à modifier, archiver, supprimer ou traiter (ou titre de la fiche).' },
        registre: { type: 'string', description: 'Nom du registre (actions sur les fiches).' },
        valeurs: { type: 'object', description: 'Valeurs des champs, par clé ou libellé. Dates : AAAA-MM-JJ ; date et heure : AAAA-MM-JJ HH:MM (heure locale).' }
      },
      required: ['action']
    }
  },
  ouvrir_page: {
    roles: ANIMA_ROLES,
    anyModule: [],
    description: 'Proposer d’ouvrir une page d’Aulia Flow quand l’utilisateur demande d’y aller (lien obtenu par pages_utiles).',
    parameters: { type: 'object', properties: { lien: { type: 'string' }, titre: { type: 'string' } }, required: ['lien'] }
  }
};

export const TOOL_NAMES = Object.keys(TOOL_RULES) as ToolName[];

/** Outils qu'ANIMA peut utiliser pour ce rôle dans cette entreprise. */
export function toolsFor(role: string, modules: readonly ModuleKey[]): ToolName[] {
  if (!(ANIMA_ROLES as readonly string[]).includes(role)) return [];
  return TOOL_NAMES.filter((name) => {
    const rule = TOOL_RULES[name];
    return rule.roles.includes(role as AnimaRole) && (!rule.anyModule.length || rule.anyModule.some((key) => modules.includes(key)));
  });
}

/** ANIMA est disponible pour ce compte : rôle métier et module ANIMA activé par le DG. */
export function animaEnabled(role: string, modules: readonly ModuleKey[]): boolean {
  return (ANIMA_ROLES as readonly string[]).includes(role) && modules.includes('anima');
}

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
// « +243 812… » ou « 0812… » ; pas les montants ni les dates
const PHONE = /\+\d[\d\s().-]{7,}\d|\b0\d(?:[\s.-]?\d){7,10}\b/g;

/** Les e-mails et numéros saisis dans une question ne partent pas vers le moteur de langage. */
export function redact(text: string): string {
  return text.replace(EMAIL, '[e-mail]').replace(PHONE, '[numéro]');
}

/**
 * Masquage réversible pour une question : chaque e-mail ou numéro devient « [e-mail 1] »,
 * « [numéro 2] »… Le moteur de langage ne voit que ces jetons ; s'il les reprend dans une
 * action (fiche client, registre), la vraie valeur est remise côté serveur.
 */
export class Vault {
  private map = new Map<string, string>();
  private n = { mail: 0, tel: 0 };
  hide(text: string): string {
    const token = (kind: 'mail' | 'tel', value: string) => {
      for (const [k, v] of this.map) if (v === value) return k;
      const k = kind === 'mail' ? `[e-mail ${++this.n.mail}]` : `[numéro ${++this.n.tel}]`;
      this.map.set(k, value);
      return k;
    };
    return text.replace(EMAIL, (v) => token('mail', v)).replace(PHONE, (v) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? v : token('tel', v.trim())));
  }
  /** Remet les vraies valeurs dans une valeur quelconque (chaîne, liste, objet). */
  restore(value: unknown): unknown {
    if (typeof value === 'string') return value.replace(/\[(e-mail|numéro) \d+\]/g, (k) => this.map.get(k) ?? k);
    if (Array.isArray(value)) return value.map((v) => this.restore(v));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this.restore(v)]));
    return value;
  }
}

/** Chemin interne sûr (lien proposé par ANIMA) ; sinon null. */
export function safeInternalPath(href: string): string | null {
  return /^\/dashboard(\/[A-Za-z0-9_\-/]*)?(\?[A-Za-z0-9_=&%-]*)?$/.test(href) && !href.includes('//') ? href : null;
}

/** Une question bien formée : texte non vide, limité, historique court et propre. */
export type Turn = { role: 'user' | 'assistant'; content: string };
export function cleanHistory(raw: unknown, max = 10): Turn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is Turn => !!t && typeof t === 'object' && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string' && t.content.trim().length > 0)
    .slice(-max)
    .map((t) => ({ role: t.role, content: t.content.trim().slice(0, 1500) }));
}
