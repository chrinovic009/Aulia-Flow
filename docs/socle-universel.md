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
