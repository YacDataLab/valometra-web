# Vue Marché immersive

## Architecture

La vue Marché dessine les contours IRIS sur le Plan IGN. Seul l’IRIS actif reçoit un remplissage turquoise à 18 %. Le panneau
Valometra est anthracite et défile indépendamment sur ordinateur. Sur mobile
il se réduit au bas de la carte. La navigation commune du site reste disponible.
Le panneau a sa propre palette et sa propre typographie. Le fond IGN reste en couleur.

- `public/js/map.js` charge Leaflet, cadre Grenoble, dessine les contours et
  transmet les activations directes des polygones. Entrée ou Espace sur un
  polygone déclenchent la même action qu'un clic.
- `public/js/market-iris.js` affecte les ventes aux IRIS et calcule les
  distributions, médianes et comparaisons. L'affectation est faite une fois,
  puis les dates bornent les agrégats. Les couleurs des contours indiquent
  seulement le survol, le focus et la sélection.
- `public/js/iris-dashboard.js` gère la période, le panneau, les messages
  d'erreur, les cartes de chiffres et la distribution.
- `public/js/market.js` conserve le classement, le tableau et l'export.
  Les filtres de transactions sont désormais dans Statistiques. Les contrôles
  d'affichage des points de vente et la restriction au cadrage ont été retirés.

## Données

[Audit P0 et provenance du jeu](iris-dashboard-p0.md). Recalcul sur les
fichiers du dépôt : 4 620 lignes publiées, 2 450 rattachées à un IRIS de
Grenoble, 70 zones, dont 66 avec des ventes et 62 au seuil de 10.
Couverture du 1er juillet 2025 au 30 juin 2026.

Le dénominateur de Grenoble comprend toutes les ventes éligibles rattachées à
un IRIS unique, y compris les ventes du secteur sélectionné. Les dates, le
seuil d'affichage et les critères de validité sont identiques pour les deux
populations. Les lignes publiées ne permettent pas de vérifier le dédoublonnage
par mutation.

Le prix médian est la médiane des quotients individuels prix/surface.
Prix médian et distribution sont masqués sous 10 ventes. La médiane de surface utilise les seules surfaces valides des ventes retenues.
L'écart avec Grenoble exige dix ventes dans les deux populations.
Les tranches de prix sont bornées à 2 500, 3 500, 4 500 et 5 500 €/m²,
celles de surface à 30, 50, 70 et 90 m². Chaque seuil appartient à la tranche
qui commence à ce seuil. Sous 10 ventes, les statistiques locales sont masquées
et le compteur reste visible. L’anneau des prix compte les ventes strictement
sous la médiane de Grenoble sur la même période. Celui des DPE utilise les
diagnostics A à G valides, avec au moins 10 diagnostics connus. L’histogramme DPE
décrit toutes les ventes éligibles et distingue les diagnostics manquants ou
invalides. Les volumes incluent les mois sans vente dans la période choisie.
Ils ne constituent pas une tendance annuelle.
Les pourcentages entiers de l'histogramme totalisent 100 %, grâce à
l'attribution des points d'arrondi selon les plus grands restes.

## Vérification locale

```sh
python3 -m http.server 18755 --bind 127.0.0.1 --directory public
```

Ouvrir `http://127.0.0.1:18755/#market`. Le jeu complet donne une médiane
de 2 478 €/m² pour Grenoble. L'IRIS 381850102 donne 66 ventes et 3 208 €/m².

`npm test` et `npm run format:check` contrôlent le build, le code et
les régressions. Avec Playwright installé, le scénario navigateur est
`VALOMETRA_CAPTURES=./captures node tests/iris-dashboard.browser.mjs`.
Les variables facultatives `PLAYWRIGHT_MODULE`, `PLAYWRIGHT_CHROMIUM` et
`VALOMETRA_URL` indiquent le module, le navigateur et l'origine du serveur.


## Présentation et dépendances

Le panneau sépare les graphiques de prix et de logement, tout en gardant les
trois indicateurs principaux visibles. Les anneaux sont des SVG natifs, les
barres utilisent des éléments HTML et les pictogrammes réutilisent le sprite
Tabler (MIT) du projet. Aucune dépendance ou ressource Electricity Maps n’est
importée. La navigation commune Valometra et le Plan IGN sont conservés.
