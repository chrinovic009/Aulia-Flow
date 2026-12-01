# Déploiement de production

## Mise en ligne sur Vercel (recommandé)

L’application tourne à Cape Town (`cpt1`, fixé dans `vercel.json`). La base PostgreSQL doit être **en Afrique du Sud elle aussi** : chaque page interroge la base plusieurs fois, une base en Europe rendrait chaque clic lent. Supabase ne propose pas de région africaine; utilisez par exemple Aiven (Google Cloud `africa-south1` Johannesburg, ou AWS `af-south-1` Cape Town) et activez son pool de connexions (PgBouncer).

1. **Base de production** : créez la base vide, récupérez son adresse de connexion (avec `?sslmode=require`).
2. **Migrations** (depuis votre PC, une fois puis à chaque mise à jour du schéma) : remplissez `.env.production` (voir `docs/production.env.example`) puis `npm run db:deploy:production`.
3. **Compte AULIA** : dans PowerShell, `$env:DATABASE_URL="<adresse de production>"; npm run platform:create-account`, puis fermez le terminal.
4. **Projet Vercel** : importez le dépôt GitHub `chrinovic009/Aulia-Flow`. Dans *Settings → Environment Variables* (Production), ajoutez `DATABASE_URL` (adresse du pool), `DATABASE_POOL_MAX=5`, `APP_INVITATION_PIN_SECRET`, `NEXT_PUBLIC_APP_URL` (adresse HTTPS définitive), `AULIA_ENVIRONMENT=production` et, si utilisés, `INTELLIGENCE_CRON_SECRET`, `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM`. Vérifiez dans *Settings → Functions* que la région est bien Cape Town.
5. **Domaine** : *Settings → Domains*, ajoutez par exemple `flow.votre-domaine.com` et créez chez votre registraire l’enregistrement DNS indiqué par Vercel. Le certificat HTTPS est automatique.
6. Chaque `git push` sur `main` redéploie l’application. Pensez à lancer `npm run db:deploy:production` **avant** de pousser une version qui ajoute une migration.

Installation : sur Windows et Android, ouvrir l’adresse dans Edge/Chrome puis « Installer »; sur iPhone, Safari → Partager → « Sur l’écran d’accueil ».

## Serveur dédié

## Séparer les données de test

La base locale de développement contient des données de test. **Ne l’exportez pas et ne la réutilisez pas en production.** Créez une nouvelle base PostgreSQL vide, avec un nom et des identifiants propres à la production. Les migrations créent les tables; elles ne nettoient pas les données déjà présentes. Le script de seed est volontairement vide.

Le premier démarrage de cette nouvelle base affiche l’installation initiale du DG. Après sa création, les comptes métier sont créés depuis l’application selon les règles DG/Manager.

## Variables de production

Copiez `docs/production.env.example` vers `.env.production` sur le serveur, puis remplacez toutes les valeurs d’exemple. Ce fichier est ignoré par Git. La valeur `DATABASE_URL` doit désigner la nouvelle base de production, et `NEXT_PUBLIC_APP_URL` l’adresse HTTPS définitive.

Générez `APP_INVITATION_PIN_SECRET` avec un générateur cryptographique (par exemple `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`). Conservez ce secret dans un gestionnaire de secrets ou dans le fichier privé du serveur. Ne le placez pas dans le dépôt ni dans les arguments de build.

## Appliquer le schéma et démarrer

Sur le serveur, après avoir configuré `.env.production` :

```sh
bun install --frozen-lockfile
npm run db:deploy:production
npm run build
npm run start
```

`db:deploy:production` exige explicitement `AULIA_ENVIRONMENT=production` et charge `.env.production`; les commandes Prisma locales continuent à utiliser `.env.local`. Le script applique les migrations sans supprimer de lignes. Vérifiez le nom de la base avant l’opération et gardez une sauvegarde PostgreSQL avant les mises à jour ultérieures.

Si vous utilisez Docker, fournissez `NEXT_PUBLIC_APP_URL` comme argument au build, par exemple `--build-arg NEXT_PUBLIC_APP_URL=https://flow.example.com`, pour construire les métadonnées avec la bonne origine. Fournissez `DATABASE_URL` et `APP_INVITATION_PIN_SECRET` au conteneur au démarrage. Le fichier `.env.production` n’est pas copié dans l’image. N’exposez jamais PostgreSQL sur Internet; autorisez seulement la connexion depuis le serveur Next.js.

## Réseau usine et accès à distance

Architecture proposée : le serveur Aulia Flow et PostgreSQL tournent sur un hôte de l’usine. Tous les rôles atteignent l’application depuis le réseau local. Les seuls comptes du tunnel privé sont le DG, le Manager et la Finance; ils peuvent joindre l’hôte applicatif sur HTTPS depuis l’extérieur. Les autres rôles ne reçoivent pas d’accès au tunnel et restent limités au réseau de l’usine.

`deployment/tailscale-policy.hujson.example` est un exemple de règle Tailscale à intégrer dans la politique existante après remplacement des trois identités. Étiquetez uniquement le serveur Aulia Flow avec `tag:aulia-flow` et autorisez le groupe de direction/finance vers ce serveur sur TCP 443. N’écrasez pas la politique existante sans l’avoir vérifiée. N’ouvrez pas le port PostgreSQL 5432 sur le tunnel. Le pare-feu de l’hôte doit aussi limiter l’accès LAN à l’adresse réseau de l’usine.

La politique du tunnel et le contrôle des rôles dans Aulia Flow sont deux barrières distinctes : conservez les deux. Les utilisateurs distants autorisés auront besoin du client Tailscale sur leur téléphone. La configuration réelle du tailnet, du DNS, du nom de domaine et du certificat HTTPS doit être faite avec les comptes et l’infrastructure de l’usine.

## Installation Android

Le manifeste PWA et les icônes Aulia Flow sont fournis. Après déploiement en HTTPS, ouvrez l’adresse de l’application dans Chrome sur Android, puis choisissez **⋮ > Installer l’application**. L’application utilise le même serveur, les mêmes routes et la même base PostgreSQL que les postes de l’usine; elle n’embarque aucune base locale. Les personnes autorisées à distance doivent d’abord activer leur tunnel. Les données ne sont pas disponibles hors ligne.

## Sauvegardes

Configurez des sauvegardes PostgreSQL automatiques, chiffrées et stockées hors de l’hôte applicatif. Avant la livraison, effectuez au moins un exercice de restauration sur une base de vérification et confirmez que les comptes DG/Manager/Finance sont les seuls habilités hors usine.
