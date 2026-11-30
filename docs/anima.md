# ANIMA dans Aulia Flow

ANIMA est l’intelligence transversale d’AULIA. Dans Aulia Flow, elle aide chaque personne à piloter l’entreprise, à l’écrit ou à la voix : elle lit et cherche dans la base (selon le rôle), explique les alertes, guide vers les pages, et prépare les ajouts, modifications, suppressions et décisions que la personne lui demande — exécutés seulement après sa confirmation.

## Activation

Module **`anima`** (« ANIMA — assistante d’intelligence »), désactivé par défaut. Le DG l’active dans **Paramètres de l’entreprise** : c’est son accord pour que les questions et les chiffres utiles à la réponse soient traités par le moteur de langage. Le serveur doit aussi avoir `ANIMA_LLM_API_KEY` (voir `env.example.txt`).

L’orbe apparaît alors en bas à droite de toutes les pages du tableau de bord, aux couleurs du thème actif (Ivoire, Noir, Royal…, clair ou sombre). Les comptes AULIA (plateforme) ne l’ont pas : ils ne voient jamais les données métier.

## Ce qu’ANIMA peut lire

Toujours avec le client cloisonné de l’entreprise (`db` du contexte). Chaque outil n’est proposé qu’aux rôles qui voient déjà ces données et seulement si le module est actif (`src/lib/anima/scope.ts`, testé dans `tests/anima.test.ts`).

| Outil | Rôles | Modules |
| --- | --- | --- |
| `alertes` — alertes du moteur d’intelligence pour le rôle, limites de l’analyse | tous | — |
| `previsions_demande` — prévision à 4 semaines (Holt) | DG, Manager, Commercial, Production, Logistique | ventes |
| `etat_stocks` — quantité, seuil, consommation, jours de couverture | DG, Manager, Logistique, Dépôt, Production, Commercial (produits seulement) | stocks |
| `ventes_periode` — livraisons, montants par référence, meilleurs clients, commandes en cours | DG, Manager, Commercial, Finance, Logistique | ventes |
| `creances_clients` — soldes, échus, retards, dépassements de plafond | DG, Manager, Finance, Commercial | finance ou ventes |
| `tresorerie_periode` — encaissements par mode, dépenses par catégorie, écarts de caisse | DG, Finance | finance |
| `operations_periode` — production et rebuts par ligne, arrêts, contrôles qualité | DG, Manager, Production | production, maintenance ou qualité |
| `pages_utiles` — pages de l’espace de la personne, pour dire où agir | tous | — |

`rechercher` couvre aussi produits, intrants, clients, fournisseurs, bons de sortie, factures, demandes d’intrants, notifications et registres sur mesure, chacun pour les rôles qui y ont accès. Hors du pilotage de l’entreprise, ANIMA décline en une phrase.

## Ce qu’ANIMA peut faire — sur demande et après confirmation

1. La personne demande (« enregistre une dépense de 150 $ de carburant », « archive la référence Eau 1,5 L », « ajoute le patient… »). ANIMA n’agit jamais de sa propre initiative.
2. ANIMA prépare une **proposition** (`src/lib/anima/prepare.ts`) : elle retrouve les références par leur nom (produit, intrant, client, bon, facture, fiche…), convertit les valeurs, signale ce qui manque ou est ambigu et pose la question au lieu d’inventer.
3. Une carte de confirmation s’affiche sous sa réponse : récapitulatif, **Confirmer** / **Annuler** (rouge pour une suppression).
4. Au clic, c’est le navigateur de la personne qui appelle **la même route que le formulaire habituel**, avec sa session et une clé `Idempotency-Key` : droits, contrôles métier, journal d’audit et protection contre les doublons sont ceux d’Aulia Flow. ANIMA n’écrit jamais elle-même dans la base.

Le catalogue (`src/lib/anima/actions.ts`, testé) reprend les formulaires de chaque espace : objectifs, postes, approbations et clôture (Manager) ; références produits et intrants — création, modification, archivage (Manager) ; clients, fournisseurs ; dépenses, clôtures de caisse, plafonds de crédit, encaissements, décisions sur les bons (Finance) ; lots, demandes d’intrants, contrôles qualité, arrêts (Production) ; réceptions, véhicules, transferts (Logistique) ; tarifs, campagnes (Commercial) ; entrées de stock, inventaires, retours d’emballages, traitement des demandes (Dépôt) ; notifications ; fiches des registres sur mesure — ajout, modification, suppression, selon les droits de chaque registre. « Ouvrir la page » est proposé de la même façon.

Volontairement exclus : comptes utilisateurs, invitations et PIN, paramètres de l’entreprise, conception des registres, plateforme AULIA.

## Protection

- Cloisonnement : uniquement le `db` de l’entreprise de la session (`authorizeApi`).
- E-mails et numéros sont remplacés par des jetons (« [numéro 1] ») avant le moteur de langage ; s’ils servent à une action (fiche client, registre), la vraie valeur est remise côté serveur et affichée dans la carte de confirmation.
- 30 questions par compte et par 10 minutes.
- Aucune conversation n’est enregistrée en base : l’historique reste dans l’onglet du navigateur.

## Fichiers

`src/lib/anima/` (périmètre, outils de lecture, catalogue d’actions, préparation, agent, moteur de langage), `src/app/api/anima/chat/route.ts`, `src/features/anima/components/anima-flow.tsx` (orbe et fenêtre).
