# Guide des agents pour Valometra-web

Ce fichier s'applique à l'ensemble du dépôt. Il sert de carte pour trouver le code et de point d'entrée pour les vérifications. Lire aussi `README.md`, `CLAUDE.md` et la documentation du domaine concerné. Vérifier les fichiers actuels avant de modifier un comportement : ce guide ne remplace ni le code ni les tests.

## Démarrer une tâche

- Depuis la racine du dépôt, relever la branche et les modifications locales (`git status -sb`). Préserver les changements déjà présents.
- Lire les modules et tests concernés, puis annoncer les données, parcours utilisateur ou comportements touchés.
- Limiter chaque changement à son objectif ; ne pas mêler refonte visuelle, nouvel indicateur et nouvel import de données sans nécessité démontrée.
- Si une instruction de ce fichier est devenue fausse à cause du changement, la corriger dans la même proposition.

## Carte du dépôt

| Zone | Point de départ |
| --- | --- |
| Site statique et pages | `public/index.html`, `public/style.css`, `public/js/` ; autres pages dans `public/*.html` |
| Navigation et état partagé | `public/js/app.js`, `public/js/store.js`, `public/js/config.js` |
| Estimation dans le navigateur | `public/js/estimate.js`, `public/js/engine.js`, `public/js/inference-worker.js`, artefacts dans `public/models/` |
| Explorateur du marché | `public/js/market.js` (filtres, chiffres, graphiques et tableau), `public/js/map.js` (Leaflet et rendu de la carte) |
| Zones IRIS | `public/js/market-iris.js` (agrégation), `public/js/iris.js` (point dans polygone), `public/data/iris-grenoble-carte.geojson`, `tests/market-iris.test.mjs` |
| Données publiques | `public/data/market.json`, `metadata.json`, fichiers IRIS et Filosofi ; format et chargement dans `public/js/store.js` |
| Import et schéma de données | `scripts/build_dataviz.py`, `scripts/export_dataviz_sql.py`, `data-platform/schema.sql`, `docs/dataviz-data.md`, `tests/dataviz_data.py` |
| Service HTTP et API | `worker/service.mjs`, `worker/router.mjs`, modules de domaine dans `worker/`, migrations `drizzle/`, `tests/service.test.mjs` |
| Identité visuelle | `design/tokens/valometra.tokens.json` est la source des jetons ; `public/brand/tokens.css` est généré. Lire `docs/08_design/` |
| Assemblage | `scripts/chrome.py` génère les en-têtes et pieds de page communs ; `scripts/build.py` construit `dist/` ; `scripts/build_cloudflare.py` prépare Cloudflare |
| CI et qualité | `.github/workflows/checks.yml`, `.github/python-quality-requirements.txt`, `tests/` |

L'estimation CatBoost utilise Pyodide dans le navigateur ; le Worker Cloudflare sert les fichiers, applique les en-têtes et gère une API avec D1. Ne pas déplacer une estimation côté serveur ni exposer une donnée d'adresse sans une décision produit explicite.

## Développement et contrôles

- Prérequis indiqués par le dépôt : Node.js 24 et Python 3.12. Exécuter les commandes depuis la racine.
- `npm test` est le contrôle de référence : il génère les pages communes, construit le Worker, lance les tests Node, la régression des modèles et les tests de données Python.
- `npm run format:check` vérifie le format Prettier ; `npm run format` le corrige. Examiner son diff pour éviter de reformater des fichiers sans rapport.
- En cas de changement visuel, compléter les tests automatiques par une vérification réelle sur navigateur, ordinateur et mobile ; vérifier les deux thèmes, la navigation clavier et la lisibilité de la carte.
- Pour les fichiers Python couverts par la CI, consulter `.github/workflows/checks.yml` : Bandit (zéro alerte moyenne ou élevée), Pylint (au moins 9,5/10), couverture avec branches (au moins 80 %) et audit des dépendances. Les règles plus générales sont dans `CLAUDE.md`. Rapporter les commandes et résultats réellement obtenus, sans prétendre qu'un contrôle non exécuté est passé.
- `dist/` est généré et ignoré par Git : ne pas le versionner. Ne pas modifier directement les artefacts de modèle dans `public/models/` ; suivre `CLAUDE.md` pour tout changement de modèle.

## Carte, chiffres et données

- La vue IRIS actuelle concerne Grenoble (`38185`) : le mode `iris` utilise les contours `iris-grenoble-carte.geojson`, associe les ventes géolocalisées aux polygones et calcule une médiane des prix par m². Dans `market-iris.js`, le résultat est masqué sous `MIN_IRIS_SALES = 10`. Vérifier le code et le test avant de changer ces choix.
- L'explorateur actuel affiche aussi des ventes regroupées par coordonnées, une légende, des filtres, une courbe et un tableau. Pour une nouvelle vue, vérifier l'interaction avec les filtres et le mode de carte existants.
- Ne pas confondre `public/data/market.json`, utilisé par l'interface, avec le schéma/import DVF de `data-platform/`. Lire `docs/dataviz-data.md` pour la source, la couverture et le grain. Une mutation peut contenir plusieurs lignes, locaux ou parcelles : ne jamais compter son montant plusieurs fois ou l'attribuer automatiquement à un seul bien.
- Avant d'ajouter un KPI, expliciter population, dates, unité, grain, exclusions, traitement des valeurs absentes, rattachement géographique et seuil de fiabilité. Prévoir des cas tests calculables à la main. Ne pas inventer une colonne, une API ou une statistique absente des sources.
- Conserver les rues et libellés lisibles sur le Plan IGN : privilégier des contours IRIS et un remplissage suffisamment transparent si une zone doit être colorée. Contrôler le rendu sur la carte réelle.

## Sécurité, vie privée et publication

- Suivre les règles de `CLAUDE.md` pour les secrets, adresses, modèles et textes chiffrés. Une nouvelle source externe peut demander une mise à jour de la CSP dans `worker/security.mjs` et des tests associés.
- Dans l'API, préserver les contrôles d'identité et d'origine, la validation des entrées, les requêtes SQL paramétrées et le cache désactivé sur les pages privées. Les en-têtes d'identité de la passerelle Sites ne constituent pas une authentification autonome.
- La CI (`.github/workflows/checks.yml`) teste les push et PR ; les déploiements Cloudflare ont des conditions distinctes. Ne jamais supposer qu'un test local ou une PR publie le site. Vérifier la branche et la cible avant toute publication.

## Présenter le résultat

Résumer ce qui a changé et pourquoi, les fichiers concernés, les vérifications effectivement exécutées et leurs résultats, les limites connues et l'effet éventuel sur les estimations ou les indicateurs. Si un test ou une vérification navigateur manque, le dire clairement.
