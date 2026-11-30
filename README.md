# Aulia Flow

**L’intelligence organisationnelle d’AULIA** — le « sang » de l’organisme AULIA : faire circuler les ressources, les informations et les opérations d’une entreprise, puis en tirer des alertes et des prévisions utiles.

Aulia Flow s’adresse à **toute entreprise**, de la PME au grand groupe, de la mine au commerce : industrie et transformation, mines et carrières, commerce de détail, distribution et négoce, agriculture, BTP, services. Chaque entreprise active les modules dont elle a besoin et travaille avec son propre vocabulaire.

## Ce que fait Aulia Flow

| Module | Contenu |
| --- | --- |
| Production / exploitation | Lots produits ou extraits, consommation d’intrants, objectifs, rendement, coûts de revient |
| Qualité | Contrôles avec paramètres libres (pH, teneur, humidité…), résultat calculé selon les limites |
| Équipements & maintenance | Arrêts, pannes, temps d’indisponibilité |
| Stocks & dépôts | Mouvements, réceptions, inventaires physiques, seuils d’alerte |
| Ventes & clients | Clients, tarifs, commandes, bons de sortie, plafonds de crédit |
| Finance & trésorerie | Encaissements (espèces, banque, M-Pesa, Orange Money, Airtel Money), créances, dépenses, clôtures de caisse |
| Logistique | Expéditions, véhicules, transferts entre sites |
| Emballages consignés | Contenants réutilisables en circulation (bonbonnes, fûts, casiers, bouteilles de gaz…) |
| Marketing | Campagnes, zones, analyses commerciales |
| Équipes | Postes, équipes et présences |

**Intelligence** (page `/dashboard/intelligence`, alertes en tête des tableaux de pilotage et notifications) :

- jours de couverture du stock, date de rupture estimée et quantité à réapprovisionner ;
- prévision de la demande à 4 semaines par référence (lissage exponentiel de Holt) et comparaison au stock ;
- rebuts anormaux par ligne, arrêts en hausse et pannes récurrentes ;
- contrôles qualité non conformes ;
- créances échues, clients au-delà de leur plafond, écarts de caisse répétés, dépenses en forte hausse ;
- écarts d’inventaire significatifs ;
- clients réguliers qui décrochent.

Chaque alerte explique ce qui a été observé, pourquoi c’est important et quoi faire. Le moteur indique aussi ce qu’il ne peut pas encore analyser faute de données. Détails : [docs/intelligence.md](docs/intelligence.md).

## Plusieurs entreprises, totalement cloisonnées

Une même installation sert plusieurs entreprises. Toutes les données métier portent l’identifiant de leur entreprise et chaque requête est filtrée automatiquement : une donnée d’une autre entreprise est introuvable, même si son identifiant est connu. Les administrateurs de la plateforme AULIA créent les entreprises clientes et leur DG depuis l’espace **AULIA › Entreprises clientes** ; ils ne voient que des compteurs, jamais les données métier. Détails : [docs/multi-entreprise.md](docs/multi-entreprise.md).

## Toute entreprise, même hors ligne

Clinique, école, hôtel, agence immobilière, transporteur, ONG, coopérative d’épargne, administration, mine ou boutique : chaque DG décrit ses propres **registres** (patients, élèves, chambres, biens, contrats…), facture ses **services**, gère **fournisseurs et achats**, et choisit quels postes consultent ou remplissent quoi. Sans réseau, les pages déjà ouvertes restent consultables et les saisies sont envoyées automatiquement, sans doublon, au retour de la connexion. Détails : [docs/socle-universel.md](docs/socle-universel.md).

## Démarrage

```sh
npm install
cp env.example.txt .env.local   # puis renseigner les valeurs
npm run db:deploy               # applique les migrations
npm run dev
```

Il n’y a pas d’inscription en ligne. La chaîne des comptes est la même que dans Aulia Care :

1. un **compte AULIA** est créé en ligne de commande : `npm run platform:create-account` ;
2. il ouvre chaque **entreprise cliente** et crée son **DG** (PIN provisoire) depuis **AULIA › Entreprises clientes** ;
3. le **DG** crée le Manager, et le **Manager** crée les autres comptes de l’entreprise.

Sur une base existante, la migration `20261124100000_multi_organization` rattache toutes les données à une entreprise « Entreprise principale » (secteur industrie, tous modules activés) que le DG peut renommer dans **Paramètres de l’entreprise**.

## Commandes utiles

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm run start` | Build et serveur de production |
| `npm test` | Tests automatisés (cloisonnement, secteurs, registres, facturation, achats, hors ligne, intelligence, qualité) |
| `npm run typecheck` / `npm run lint` | Vérifications TypeScript et lint |
| `npm run db:migrate` / `npm run db:deploy` | Migrations Prisma (développement / production) |
| `npm run platform:create-account` | Créer un compte AULIA (plateforme) |
| `npm run intelligence:scan` | Lancer l’analyse planifiée de toutes les entreprises |

## Technique

Next.js 16 (App Router), TypeScript, PostgreSQL + Prisma 7, shadcn/ui, TanStack Query et Form, Zod. Authentification locale (mots de passe scrypt, sessions en base, PIN provisoires). Voir [AGENTS.md](AGENTS.md) pour l’architecture et les conventions, [docs/deployment.md](docs/deployment.md) pour le déploiement.

## Licence

Code propriétaire d’AULIA. L’interface s’appuie sur le modèle open source « Next.js & Shadcn UI Admin Dashboard » (licence MIT, © 2023 Kiranism) dont la notice est conservée dans [LICENSE](LICENSE), comme l’exige cette licence.
