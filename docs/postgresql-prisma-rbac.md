# PostgreSQL local, authentification et rôles

## Configuration locale

1. Copier `env.example.txt` vers `.env.local`, puis définir `POSTGRES_PASSWORD`, `DATABASE_URL`, `APP_INVITATION_PIN_SECRET` (secret aléatoire d’au moins 32 caractères) et `NEXT_PUBLIC_APP_URL`.
2. Démarrer PostgreSQL : `docker compose --env-file .env.local -f compose.postgres.yml up -d postgres`.
3. Générer le client et appliquer les migrations : `npm run db:generate`, puis `npm run db:deploy`.
4. Démarrer Next.js avec `npm run dev`.

Ne committer ni `.env.local` ni les secrets. Pour un déploiement, la base doit être administrée avec des sauvegardes et `APP_INVITATION_PIN_SECRET` doit rester identique dans l’environnement.

## Comptes existants après retrait de Clerk

La migration conserve les comptes, leurs adresses, noms et rôles. Les comptes existants n’ont pas de mot de passe local. Un administrateur de la machine doit initialiser chaque compte actif depuis PowerShell avec `npm run auth:set-password -- adresse@exemple.com`, puis saisir un mot de passe d’au moins 12 caractères. Cette commande vérifie que la base configurée est locale. Initialisez d’abord le DG; il pourra ensuite créer le Manager.

Sur une base réellement vide, `/auth/sign-up` crée la première entreprise et son DG (administrateur de la plateforme). Dès qu’un compte ou une invitation existe, l’inscription est fermée. Le DG crée le Manager; le Manager crée ensuite les autres rôles autorisés. Les comptes et sessions sont stockés dans PostgreSQL. Une invitation fournit un lien à transmettre manuellement, valable 15 minutes, et un PIN de secours affiché une seule fois. Si le lien expire, le PIN permet d’obtenir un nouveau lien local. Aucune fonction d’envoi d’e-mail n’est configurée.

Les mots de passe sont hachés avec scrypt. Les sessions sont conservées sous forme de hash en base et utilisent un cookie HttpOnly, SameSite=Lax. Les API vérifient la session et le rôle côté serveur; le menu latéral ne constitue pas un contrôle de sécurité.

`prisma/seed.ts` n’insère aucune donnée métier. Tous les utilisateurs, produits, commandes et mouvements doivent être saisis par les utilisateurs autorisés.

## Rôles et données

Les rôles sont `DG`, `MANAGER`, `FINANCE`, `LOGISTICS`, `PRODUCTION`, `MARKETING` et `DEPOT`, communs à toutes les entreprises. Chaque entreprise a un seul DG. Les montants sont conservés en décimal exact, dans la devise de référence de l’entreprise (CDF par défaut).

Toutes les données métier sont rattachées à une entreprise : voir [multi-entreprise.md](multi-entreprise.md).
