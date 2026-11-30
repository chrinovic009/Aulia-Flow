/** Guide d'utilisation intégré, par thème. Chaque section : titre, à qui elle s'adresse, étapes. */
export type GuideSection = { id: string; title: string; audience: string; steps: string[] };

export const GUIDE: GuideSection[] = [
  {
    id: 'demarrer',
    title: 'Premiers pas',
    audience: 'Tout le monde',
    steps: [
      'Connectez-vous avec l’identifiant et le PIN provisoire reçus, puis choisissez votre mot de passe.',
      'Le menu de gauche ne montre que ce qui concerne votre poste et les modules activés par votre entreprise.',
      'Sur téléphone, ouvrez le menu du navigateur puis « Ajouter à l’écran d’accueil » pour installer Aulia Flow comme une application.',
      'L’icône de cloche affiche vos notifications ; « Intelligence » explique les alertes et prévisions.'
    ]
  },
  {
    id: 'dg',
    title: 'Mettre en place l’entreprise',
    audience: 'Directeur Général',
    steps: [
      'Paramètres de l’entreprise : complétez la raison sociale, le RCCM, l’Id. Nat., le NIF, l’adresse et le logo ; cochez la TVA si vous y êtes assujetti.',
      'Sites & points de vente : créez vos usines, dépôts, boutiques et agences, puis rattachez les comptes qui ne travaillent que sur un site.',
      'Accès utilisateurs : invitez votre Manager ; il invitera ensuite les autres équipes en précisant leur intitulé de poste.',
      'Rôles personnalisés : composez des rôles sur mesure (caissier, comptable, pharmacien…) en cochant les pages autorisées, puis attribuez-les.',
      'Concevoir les registres : installez les modèles de votre secteur ou créez vos propres fiches (patients, élèves, chambres, contrats…).'
    ]
  },
  {
    id: 'caisse',
    title: 'Vendre au comptoir',
    audience: 'Caisse et points de vente',
    steps: [
      'Ouvrez « Caisse », touchez les articles pour les ajouter au ticket, ajustez les quantités avec − et +.',
      'Un article hors catalogue s’ajoute avec sa désignation et son prix en bas de l’écran.',
      'Choisissez le mode de paiement ; en espèces, saisissez le montant reçu pour voir la monnaie à rendre.',
      '« Encaisser » enregistre la vente, sort le stock du point de vente et ouvre le ticket à imprimer.',
      'Sans réseau, la vente est gardée sur l’appareil et envoyée automatiquement au retour de la connexion.'
    ]
  },
  {
    id: 'factures',
    title: 'Facturer et encaisser',
    audience: 'Finance et direction',
    steps: [
      'Facturation › Nouvelle facture : choisissez le client (ou créez-le), ajoutez les lignes, l’échéance et, si besoin, la TVA.',
      'Cliquez sur le numéro d’une facture pour l’imprimer ou l’enregistrer en PDF avec votre logo.',
      'Les encaissements se saisissent dans « Caisses & encaissements » ; le solde de la facture se met à jour.'
    ]
  },
  {
    id: 'achats',
    title: 'Acheter et réceptionner',
    audience: 'Gestion, logistique, finance',
    steps: [
      'Fournisseurs & achats : ajoutez vos fournisseurs, puis créez un bon de commande avec ses lignes.',
      'À la livraison, ouvrez le bon et saisissez les quantités reçues (ou « Tout reçu ») : le stock est mis à jour.',
      'La finance enregistre les règlements depuis le même bon ; le bon s’imprime pour être signé.'
    ]
  },
  {
    id: 'rh',
    title: 'Personnel, présences, congés et paie',
    audience: 'Direction, Manager, Finance',
    steps: [
      'RH & paie › Personnel : créez chaque employé avec son salaire de base, ses primes et indemnités, son nombre de personnes à charge.',
      'Présences : chaque jour, marquez seulement les absents, retards et congés ; tout le monde est présent par défaut.',
      'Congés : enregistrez la demande, puis accordez-la ou refusez-la ; un congé accordé s’inscrit au pointage.',
      'Paie : choisissez le mois et « Calculer la paie » (CNSS, IPR, INPP, ONEM, absences). Vérifiez, validez, puis marquez comme payée.',
      'Chaque bulletin s’imprime depuis la paie. Les taux se règlent dans « Paramètres de paie » (DG).'
    ]
  },
  {
    id: 'compta',
    title: 'Comptabilité',
    audience: 'Comptable, Finance, Direction',
    steps: [
      'Tout est comptabilisé automatiquement : ventes, encaissements, dépenses, réceptions d’achats, paies.',
      'Choisissez la période puis consultez le journal, le grand livre d’un compte, la balance, le compte de résultat, le bilan et la TVA.',
      'Les écritures particulières (capital, emprunts, amortissements, stock de fin d’année) se passent dans « Écriture manuelle » ; elle doit être équilibrée.',
      'Exportez journal et balance au format Excel (CSV) pour votre expert-comptable.'
    ]
  },
  {
    id: 'registres',
    title: 'Registres sur mesure',
    audience: 'Tous les postes autorisés',
    steps: [
      'Registres : ouvrez un registre, « Nouvelle fiche », remplissez les champs ; les champs marqués * sont obligatoires.',
      'Recherchez une fiche avec la barre de recherche ; touchez une fiche pour la modifier.',
      '« Exporter » télécharge toutes les fiches au format Excel.'
    ]
  },
  {
    id: 'hors-ligne',
    title: 'Travailler sans réseau',
    audience: 'Tout le monde',
    steps: [
      'Ouvrez au moins une fois, avec réseau, les pages dont vous aurez besoin : elles restent consultables hors ligne.',
      'Sans réseau, un indicateur orange « Hors ligne » apparaît en haut de l’écran ; continuez vos ventes, fiches, pointages et saisies.',
      'Au retour du réseau, tout part automatiquement, dans l’ordre, sans doublon. Touchez l’indicateur pour voir ce qui attend.',
      'Si le serveur refuse une saisie (stock insuffisant, par exemple), elle apparaît « à revoir » avec le motif : ressaisissez-la.',
      'Ne vous déconnectez pas tant que des saisies attendent : elles ne partent que sous votre compte.'
    ]
  }
];
