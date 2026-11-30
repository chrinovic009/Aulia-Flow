# Moteur d’intelligence

`src/lib/intelligence/engine.ts` est un module pur (sans base de données) : il reçoit les données récentes d’une entreprise et renvoie des alertes, des prévisions et la liste de ce qu’il n’a pas pu analyser. `src/lib/intelligence/load.ts` charge ces données avec le client cloisonné de l’entreprise.

Les méthodes sont volontairement simples et vérifiables : moyennes, écarts-types, médianes, lissage exponentiel de Holt. Aucune alerte n’exécute d’action ; elle propose quoi vérifier ou faire.

| Analyse | Règle |
| --- | --- |
| Rupture / couverture | Consommation moyenne sur 28 jours → jours de couverture. Critique si stock épuisé ou < 3 jours ; à surveiller si sous le seuil ou < 7 jours. Quantité proposée : 14 jours de consommation + seuil − stock |
| Prévision de la demande | Livraisons hebdomadaires sur 12 semaines (≥ 4 semaines actives), prévision à 4 semaines par Holt. Alerte si la tendance dépasse ±25 % ou si le stock couvre moins d’une semaine |
| Rebuts | Taux sur 7 jours comparé aux 4 semaines précédentes (seuil : max(×1,5 ; moyenne + 2 écarts-types), ≥ 3 %) |
| Arrêts | Minutes d’arrêt sur 7 jours > 1,5 × la moyenne hebdomadaire et ≥ 60 min ; panne récurrente si le même motif revient 3 fois en 14 jours |
| Qualité | Contrôles non conformes sur 7 jours |
| Créances | Factures échues ; critique au-delà de 30 jours |
| Crédit | Encours supérieur au plafond |
| Caisse | Au moins 2 clôtures avec écart en 14 jours |
| Dépenses | Projection du mois > 1,5 × la moyenne des 3 mois précédents, par catégorie |
| Inventaire | Écart > 2 % entre théorique et compté |
| Clients | Client d’au moins 4 commandes sans commande depuis plus de 2 fois son intervalle habituel (et > 14 jours) |

Seuls les modules activés sont analysés. Chaque alerte cible les rôles concernés.

## Notifications

Les alertes critiques et à surveiller deviennent des notifications (`AppNotification`), une fois par jour et par situation (clé `insight:<situation>:<jour>:<utilisateur>`).

Elles sont publiées quand quelqu’un ouvre la page Intelligence et par l’analyse planifiée : `POST /api/intelligence/scan` avec l’en-tête `Authorization: Bearer <INTELLIGENCE_CRON_SECRET>` (secret de 32 caractères minimum), ou `npm run intelligence:scan`. Planifiez cet appel une à quelques fois par jour (Planificateur de tâches Windows, cron, Vercel Cron).

## Branchement avec ANIMA

Le moteur renvoie des objets structurés (`IntelligenceReport`) prêts à être consommés par un agent : situation, gravité, rôles concernés, recommandation et lien vers le module. ANIMA les utilise via l’outil `alertes` (voir [anima.md](anima.md)).
