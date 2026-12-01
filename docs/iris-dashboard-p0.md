# Tableau de bord IRIS de Grenoble — P0

## Lot 0 · Validation des données

Source utilisée par le site : `public/data/market.json`, ajouté dans `a5fdf19`
et déplacé dans `74b3c44`. Il couvre les appartements du jeu publié Valometra
du 1er juillet 2025 au 30 juin 2026. La base DVF sur cinq ans est distincte.
Le JSON ne contient ni identifiant de mutation ni type de local par ligne.
Le dédoublonnage par mutation et l'exhaustivité DVF ne peuvent pas être établis.
Les coordonnées sont celles des parcelles.

Au commit de référence `5b3f5bd`, le contrôle reproductible
`node --test tests/market-iris.test.mjs` porte sur 4 620 lignes, dont 2 450 à
Grenoble, avec prix, surfaces, dates et coordonnées valides pour ce sous-ensemble.
Les 70 codes IRIS IGN 2022 sont uniques et valides. Les 2 450 lignes sont
affectées à un IRIS unique. 66 IRIS ont des ventes, dont 62 au seuil de 10.
Quatre IRIS ont de 1 à 9 ventes et quatre sont vides.

La médiane porte sur les prix au m² individuels. Le seuil de 10 est une
règle d'affichage. La période affichée est l'intersection des filtres avec la
couverture des données. Le cadrage de la carte ne limite pas l'échantillon.

## Périmètre visuel

Le panneau reprend l'en-tête, les séparateurs et les cartes compactes de la
maquette, avec les couleurs Valometra. Les sections évolution, distribution
et caractéristiques du secteur sont reportées. Les chemins IRIS ont un
remplissage transparent pour conserver le Plan IGN lisible.

## Essai local et vérifications

Depuis la racine du dépôt, démarrer un serveur statique, puis ouvrir
`http://127.0.0.1:18743/?couleur=iris#market`.

```sh
python3 -m http.server 18743 --bind 127.0.0.1 --directory public
```

Choisir l’IRIS `381850102` avec les filtres par défaut. Le panneau affiche
3 208 €/m² et 66 ventes. Régler ensuite le prix maximum sur 1 € pour
vérifier le compteur à zéro et l’absence de médiane.

`npm test` exécute le build, les tests Node et les tests Python existants.
`npm run format:check` contrôle les fichiers JavaScript et CSS. Le scénario
navigateur est indépendant de la CI et utilise Playwright sans ajouter de
dépendance au site. Il nécessite un navigateur Chromium disponible et le
serveur statique démarré. Avec Playwright déjà installé, exécuter :

```sh
VALOMETRA_CAPTURES=./captures node tests/iris-dashboard.browser.mjs
```

`PLAYWRIGHT_MODULE` accepte le chemin absolu de `playwright/index.mjs`,
`PLAYWRIGHT_CHROMIUM` celui du binaire Chromium et `VALOMETRA_URL`
l’origine du serveur. Sans `VALOMETRA_CAPTURES`, le scénario ne produit pas
de captures et ne dépend pas du chargement des tuiles IGN.
