# Socle universel et mode hors ligne

Aulia Flow s'adapte à **toute** entreprise, qu'elle produise, vende, soigne, enseigne, loge, transporte ou accompagne.

## Secteurs

Industrie, mines, construction, commerce, distribution, services, agriculture, **santé**, **éducation**, **hôtellerie & restauration**, **immobilier**, **transport & logistique**, **ONG & associations**, **services financiers**, **secteur public**, autre. Chaque secteur propose ses modules, son vocabulaire (Patient, Élève, Bien, Usager…) et ses registres de départ. Tout reste modifiable par le DG.

## Registres sur mesure (module `registers`)

Le DG décrit les fiches propres à son activité (**Concevoir les registres**) :

- champs typés : texte, texte long, nombre (avec unité), montant, date, date et heure, liste de choix, oui/non, téléphone, e-mail ;
- droits par poste : *consulter* ou *remplir* (le DG voit et modifie tout) ;
- modèles prêts à l'emploi : patients, consultations, élèves, évaluations, chambres, réservations, biens, baux, véhicules, trajets, bénéficiaires, dons, crédits, projets & chantiers, contrats, personnel, équipements ;
- recherche, saisie sur mobile, export CSV (Excel) ; archivage sans perte.

Chaque registre apparaît dans le menu des postes autorisés (`/dashboard/registers/<slug>`). Une entreprise créée par la plateforme reçoit d'office les registres de son secteur.

## Facturation de services

**Facturation** (DG et Finance) : facture à lignes libres (prestation, honoraires, frais de scolarité, loyer, consultation…), client existant ou nouveau, échéance. L'encaissement se rattache ensuite depuis la caisse, comme pour une vente. Les factures de services comptent dans l'encours et la limite de crédit du client.

## Fournisseurs & achats (module `purchasing`)

Fournisseurs, bons de commande à lignes, réception partielle ou totale (entrée en stock automatique quand l'article est suivi et que le module stock est actif), règlements fournisseurs enregistrés comme dépenses rattachées au bon. Droits : réception (DG, Gestion, Logistique), règlement (DG, Finance), annulation (DG, Gestion, Finance).

## Intitulé de poste

À l'invitation, on précise le poste réel (Infirmière, Enseignant, Réceptionniste…) en plus du rôle d'accès.

## Mode hors ligne

Pensé pour les coupures de réseau (sites miniers, zones rurales, déplacements) :

1. **Consultation** : le service worker (`public/sw.js`, actif en production) garde les pages de l'espace de travail déjà ouvertes et les ressources de l'application. Sans réseau, la dernière version consultée s'affiche, sinon une page « hors ligne ».
2. **Saisie** : registres, factures, bons de commande, saisies terrain (`/api/entries/*`) et encaissements sont gardés sur l'appareil (IndexedDB) quand le réseau manque.
3. **Synchronisation automatique** au retour du réseau (événement `online`, toutes les 30 s, et synchronisation d'arrière-plan si le navigateur la permet), dans l'ordre de saisie.
4. **Sans doublon** : chaque saisie porte une clé (`Idempotency-Key` ou `clientId`) ; un rejeu renvoie la réponse d'origine (table `IdempotentRequest`).
5. **Refus métier** (stock insuffisant, crédit dépassé…) : la saisie est mise de côté dans l'indicateur de l'en-tête, avec le motif, pour être ressaisie.
6. **Sécurité** : la file est liée à l'utilisateur (jamais rejouée sous un autre compte) et les pages gardées sont effacées à la déconnexion.

Les décisions qui exigent l'état à jour (autorisation de sortie, préparation de commande) restent en ligne.

## Mise à jour d'une base existante

```bash
npm run db:deploy   # applique 20261124160000_universal_foundation
npm run db:generate
```

La migration ajoute les modules `registers` (toutes les entreprises) et `purchasing` (celles qui suivent un stock).

## Comptabilité tenue au fil de l'eau et clôture

Chaque pièce (facture, ticket, encaissement, dépense, réception d'achat, paie, immobilisation) produit une écriture enregistrée une seule fois (`JournalEntry.source` unique). Les états sont des agrégats SQL : ils restent rapides avec des centaines de milliers d'opérations. Les écritures manquantes sont rattrapées à l'ouverture de la Comptabilité et à chaque analyse planifiée.

La **clôture d'exercice** (DG) passe les amortissements (linéaires, prorata temporis), l'inventaire des stocks (stock final valorisé au dernier coût connu, annulation du stock initial, comptes 603/736), puis le résultat (131/139), et verrouille la période : plus aucune pièce datée avant la clôture ne peut être créée, modifiée ou supprimée (contrôle au niveau de l'accès aux données). Seul le dernier exercice clôturé peut être rouvert, par le DG.

La **TVA** se saisit sur les factures, tickets, bons de commande fournisseurs et dépenses (TVA récupérable). La déclaration de TVA en découle.

## Rôles personnalisés : droits côté serveur

Chaque API est rattachée aux pages qui l'utilisent (`src/config/api-permissions.ts`). Un compte doté d'un rôle personnalisé ne peut appeler que les API de ses pages : un « Caissier » limité à la caisse ne peut pas enregistrer de dépense, même en appelant l'API directement.

## Prix par point de vente et devises

Chaque point de vente peut avoir ses propres prix (Sites & points de vente › Prix par point de vente) ; la caisse applique le prix du point de vente, sinon le prix général, et le serveur impose ce prix. Les taux de change se saisissent dans Facturation ; la caisse accepte un paiement dans une autre devise, converti au dernier taux (montant, devise et taux remis sont conservés).

## Hors ligne : modifications et décisions

En plus des nouvelles saisies, sont gardées sur l'appareil et rejouées sans doublon : modifications et suppressions de fiches, décisions de sortie, préparation de commandes, réceptions de lots et d'achats, règlements fournisseurs, congés, actions de paie, pointage. À la reprise, le serveur revérifie tout ; une décision devenue impossible (stock épuisé entre-temps) est mise de côté « à revoir ».

## Langue

Le français est la langue par défaut. Chaque utilisateur peut passer l'interface en anglais (Profil › Préférences). Les textes sont traduits par un dictionnaire unique (`src/lib/i18n/en.ts`, texte français → anglais) : pour traduire un nouvel écran, il suffit d'y ajouter ses textes. Les données saisies par l'entreprise (noms, fiches) ne sont pas traduites.

## Compléments d'exploitation

- **Caisse** : annulation de ticket par avoir (direction, finance), remboursement et retour en stock ; clôture de caisse quotidienne par point de vente avec comptage des espèces, écart comptabilisé (658 manquant / 758 excédent) et rapport Z imprimable. Aucune vente ni annulation après la clôture du jour.
- **Paie** : heures supplémentaires saisies au pointage (majoration paramétrable, 195 h/mois par défaut), avances sur salaire versées en caisse (421) et retenues sur le mois choisi, bordereaux CNSS, IPR et INPP/ONEM imprimables après validation.
- **Rôles personnalisés** : en plus des pages, le DG peut limiter les actions sensibles (vendre, annuler un ticket, clôturer la caisse, régler un fournisseur, valider la paie, passer une écriture…). Le contrôle est fait par le serveur.
