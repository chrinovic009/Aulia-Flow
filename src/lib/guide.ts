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
      'Sans réseau, la vente est gardée sur l’appareil et envoyée automatiquement au retour de la connexion.',
      'Erreur ou retour client : « Annuler » à côté du ticket (direction ou finance) crée un avoir, rembourse et remet les articles en stock.',
      'En fin de journée : comptez les espèces, saisissez le montant dans « Clôture de caisse » ; l’écart est comptabilisé et le rapport Z s’imprime.'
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
      'Heures supplémentaires : saisissez-les au pointage du jour ; elles sont payées avec la majoration réglée dans les paramètres.',
      'Avances sur salaire : versez-les depuis l’onglet Paie en choisissant le mois de retenue.',
      'Paie : choisissez le mois et « Calculer la paie » (CNSS, IPR, INPP, ONEM, absences, heures sup., avances). Vérifiez, validez, puis marquez comme payée.',
      'Une fois la paie validée, imprimez les bordereaux CNSS, IPR et INPP/ONEM pour vos déclarations.',
      'Chaque bulletin s’imprime depuis la paie. Les taux se règlent dans « Paramètres de paie » (DG).'
    ]
  },
  {
    id: 'compta',
    title: 'Comptabilité',
    audience: 'Comptable, Finance, Direction',
    steps: [
      'Tout est comptabilisé automatiquement : ventes, encaissements, dépenses, réceptions d’achats, paies, immobilisations.',
      'Choisissez la période puis consultez le journal, le grand livre d’un compte, la balance, le compte de résultat, le bilan et la TVA.',
      'Les écritures particulières (capital, emprunts, amortissements, stock de fin d’année) se passent dans « Écriture manuelle » ; elle doit être équilibrée.',
      'Exportez journal et balance au format Excel (CSV) pour votre expert-comptable.',
      'En fin d’année, le DG clôture l’exercice : amortissements, inventaire, résultat ; la période est alors verrouillée.'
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

export const GUIDE_EN: GuideSection[] = [
  { id: 'demarrer', title: 'Getting started', audience: 'Everyone', steps: [
    'Sign in with the username and temporary PIN you received, then choose your password.',
    'The left menu only shows what concerns your position and the modules your company enabled.',
    'On a phone, open the browser menu and choose “Add to home screen” to install Aulia Flow like an app.',
    'The bell shows your notifications; “Intelligence” explains alerts and forecasts.'
  ] },
  { id: 'dg', title: 'Setting up the company', audience: 'Managing Director', steps: [
    'Company settings: fill in the legal name, RCCM, national ID, tax number, address and logo; tick VAT if you are registered.',
    'Sites & points of sale: create your plants, warehouses, shops and branches, then assign the accounts that work on a single site.',
    'User access: invite your Manager; they will invite the other teams with their real job titles.',
    'Custom roles: build tailored roles (cashier, accountant, pharmacist…) by ticking the allowed pages, then assign them.',
    'Design registers: install your sector templates or create your own records (patients, students, rooms, contracts…).'
  ] },
  { id: 'caisse', title: 'Counter sales', audience: 'Tills and points of sale', steps: [
    'Open “Point of sale”, tap items to add them to the receipt, adjust quantities with − and +.',
    'Add an item that is not in the catalogue with its description and price at the bottom of the screen.',
    'Choose the payment method; for cash, enter the amount received to see the change.',
    '“Charge” records the sale, takes the stock out of the point of sale and opens the receipt for printing.',
    'Without network, the sale is kept on the device and sent automatically when the connection returns.'
  ] },
  { id: 'factures', title: 'Invoicing and payments', audience: 'Finance and management', steps: [
    'Invoicing › New invoice: choose or create the customer, add lines, the due date and VAT if needed.',
    'Click an invoice number to print it or save it as a PDF with your logo.',
    'Payments are recorded in “Tills & receipts”; the invoice balance updates.'
  ] },
  { id: 'achats', title: 'Purchasing and receiving', audience: 'Management, logistics, finance', steps: [
    'Suppliers & purchasing: add your suppliers, then create a purchase order with its lines.',
    'On delivery, open the order and enter the quantities received (or “All received”): stock is updated.',
    'Finance records supplier payments from the same order; the order can be printed for signature.'
  ] },
  { id: 'rh', title: 'Staff, attendance, leave and payroll', audience: 'Management, Manager, Finance', steps: [
    'HR & payroll › Staff: create each employee with base salary, allowances and number of dependants.',
    'Attendance: every day, mark only absences, late arrivals and leave; everyone is present by default.',
    'Leave: record the request, then approve or reject it; approved leave appears in attendance.',
    'Payroll: choose the month and “Run payroll” (CNSS, IPR, INPP, ONEM, absences). Check, approve, then mark as paid.',
    'Each payslip can be printed from the payroll. Rates are set in “Payroll settings” (Managing Director).'
  ] },
  { id: 'compta', title: 'Accounting', audience: 'Accountant, Finance, Management', steps: [
    'Everything is posted automatically: sales, receipts, expenses, purchase receipts, payrolls, fixed assets.',
    'Choose the period then view the journal, an account’s ledger, the trial balance, income statement, balance sheet and VAT.',
    'Special entries (capital, loans, adjustments) go in “Manual entry”; it must balance.',
    'At year end, the Managing Director closes the year: depreciation, stock count, result — then the period is locked.'
  ] },
  { id: 'registres', title: 'Custom registers', audience: 'Authorised positions', steps: [
    'Registers: open a register, “New record”, fill in the fields; fields marked * are required.',
    'Find a record with the search bar; tap a record to edit it.',
    '“Export” downloads all records in Excel format.'
  ] },
  { id: 'hors-ligne', title: 'Working offline', audience: 'Everyone', steps: [
    'Open at least once, with network, the pages you will need: they stay available offline.',
    'Without network, an orange “Offline” indicator appears at the top; keep selling, filling records, attendance and entries.',
    'When the network returns, everything is sent automatically, in order, without duplicates. Tap the indicator to see what is waiting.',
    'If the server rejects an entry (insufficient stock, for example), it appears “to review” with the reason: enter it again.',
    'Do not sign out while entries are waiting: they are only sent under your account.'
  ] }
];
