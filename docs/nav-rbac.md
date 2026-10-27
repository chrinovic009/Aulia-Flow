# Navigation et contrôle des rôles

La navigation latérale affiche le groupe lié à l’interface active. L’authentification repose sur un compte PostgreSQL et un cookie de session local.

La sécurité ne dépend pas de la navigation : le layout serveur vérifie la session et le rôle pour chaque chemin du tableau de bord; chaque API appelle également `authorizeApi()` avec les rôles autorisés. Une route inconnue ou un rôle non autorisé est refusé côté serveur.

Les rôles sont DG, Manager, Finance, Logistique, Production, Marketing et Dépôt. Les pages partagées (profil, messagerie et notifications) requièrent une session valide.
