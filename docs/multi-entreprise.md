# Multi-entreprises, secteurs et modules

## Entreprises

Le modèle `Organization` représente une entreprise cliente : nom, secteur (`Sector`), taille, modules activés, devise de référence et vocabulaire personnalisé. Toutes les tables métier ont une colonne `organizationId` (clé étrangère, `ON DELETE RESTRICT`).

Les tables « enfants » (`ShipmentItem`, `PreorderItem`, `ProductionConsumption`, `Attendance`, `AuthSession`) sont cloisonnées par leur parent.

## Cloisonnement des données

- `src/lib/tenant-scope.ts` réécrit chaque opération Prisma : filtre `organizationId` sur les lectures, mises à jour et suppressions ; estampille les créations ; interdit de déplacer une ligne vers une autre entreprise ; refuse un modèle non déclaré (échec fermé).
- `src/lib/tenant-db.ts` expose `tenantDb(organizationId)`, un client Prisma étendu qui applique ces règles, y compris dans les transactions interactives.
- `authorizeApi()`, `requireTenant()` et `requireAppRole()` renvoient `{ user, organization, db }` : **toujours utiliser `db` de ce contexte** pour les données métier.
- `rootDb` (sans cloisonnement) est réservé à l’authentification, à la plateforme AULIA et aux paramètres de l’entreprise elle-même. Avec `rootDb`, toute création sur une table métier doit préciser `organizationId`.
- Filet de sécurité en base : la valeur par défaut de `organizationId` est `current_setting('app.organization_id', true)`. Si une création oublie l’entreprise (par exemple une création imbriquée), elle échoue sur la contrainte `NOT NULL` au lieu d’être rangée au mauvais endroit.

Limite connue : les identifiants passés en référence (par exemple `productId` d’une ligne de commande) sont vérifiés par les lectures cloisonnées des routes, pas par une contrainte composite en base.

## Secteurs, modules et vocabulaire

`src/lib/organization/catalog.ts` décrit :

- les modules (`production`, `quality`, `maintenance`, `inventory`, `sales`, `finance`, `logistics`, `consignment`, `marketing`, `teams`) et leurs dépendances ;
- les secteurs, avec leurs modules par défaut et leur vocabulaire (« Lot de minerai », « Site / fosse », « Magasin »…) ;
- les devises (CDF, USD, EUR, XAF, ZAR) et leur affichage.

`src/config/workspaces.ts` définit les espaces de chaque rôle et le module requis par chaque page. Le menu est filtré, et le serveur refuse l’accès à une page dont le module n’est pas activé. Les API indiquent aussi leur module (`authorizeApi(roles, { anyModule })`).

Un rôle n’est attribuable que si son module est actif (Production → `production`, Dépôt → `inventory`, Logistique → `logistics`, Marketing → `sales`, Finance → `finance`). On ne peut pas désactiver un module dont dépendent des comptes actifs.

## Plateforme AULIA

Les comptes de rôle `AULIA` (créés par `npm run platform:create-account`, rattachés à l’organisation interne `aulia`, marquée `isPlatform`) n’ont qu’un espace : **Entreprises clientes** (`/dashboard/platform`). Ils y créent une entreprise et son DG (PIN provisoire), la suspendent ou la réactivent. Une entreprise suspendue ne peut plus se connecter ; ses données sont conservées. Le DG crée ensuite le Manager, qui crée les autres comptes : il n’existe aucune inscription en ligne.

## Migration des données existantes

`20261124100000_multi_organization` :

1. crée `Organization` et une entreprise « Entreprise principale » (`org_principale`) si des comptes existent ;
2. ajoute `organizationId` à toutes les tables métier et y rattache les lignes existantes ;
3. rend les unicités propres à chaque entreprise (nom de produit et d’intrant, plaque, clôtures, DG) ;
4. remplace la détection « 20 L » des emballages consignés par la case `returnableContainer`, cochée automatiquement pour les références de 20 L existantes ;
5. remplace `WaterQualityTest` par `QualityCheck` (pH et conductivité deviennent des paramètres, le résultat bactériologique est repris dans la note).

Faites une sauvegarde avant de l’appliquer en production.
