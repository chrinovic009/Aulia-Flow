# Navigation et contrôle des rôles

Le menu de chaque rôle est construit côté serveur par `buildNavGroups()` (`src/config/workspaces.ts`) à partir des modules activés et du vocabulaire de l’entreprise. L’authentification repose sur un compte PostgreSQL et un cookie de session local.

La sécurité ne dépend pas du menu : le layout du tableau de bord appelle `requirePathAccess()`, qui vérifie la session, le rôle attendu pour l’URL et le module requis ; chaque API appelle `authorizeApi(roles, { anyModule })`. Une route inconnue, un rôle non autorisé ou un module inactif sont refusés côté serveur.

Les rôles sont DG, Manager, Finance, Logistique, Production (libellé selon le secteur : Exploitation, Chantier…), Marketing (ou Commercial) et Dépôt. Les pages partagées (profil, notifications, Intelligence) requièrent une session valide. L’espace AULIA (`/dashboard/platform`) est réservé aux administrateurs de la plateforme.
