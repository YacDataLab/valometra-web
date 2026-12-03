# KPI immobiliers du lot 2

Référence : audit des données du 2 décembre 2026, sur `3f6056d`.
Le jeu publié compte 4 620 lignes, dont 2 450 à Grenoble, du 1er juillet
2025 au 30 juin 2026. Les 70 secteurs rattachent 2 450 lignes grenobloises
au total, dont 66 secteurs avec au moins une vente et 62 avec au moins dix.
Les compteurs sont calculés dans les lignes du jeu. Les totaux annoncés
par commune dans les métadonnées diffèrent de cinq lignes à l’échelle de
la métropole. Le total de Grenoble concorde.

- Aperçu : médiane des quotients individuels prix/surface à partir de
  deux ventes dans Marché. L’effectif reste affiché pour une vente isolée.
- Prix selon la taille : cinq tranches bornées à 30, 50, 70 et 90 m².
  Une borne appartient à la tranche qui commence à cette borne. Le prix
  médian de chaque tranche est masqué sous 10 ventes dans la tranche.
- Écarts de prix : Q1, médiane et Q3 des prix individuels au m², calculés par
  interpolation linéaire au rang `(n − 1) × p` en indexation à partir de zéro.
  L’intervalle central s’affiche sur la période complète à partir de 20 ventes
  après application des filtres. C’est une description des prix observés.
- Comparaison : Grenoble inclut le secteur choisi. Les périodes sont
  identiques entre les deux groupes. Le panneau affiche les deux effectifs.

Le jeu Valometra est non exhaustif. Les lignes publiées ne comportent
pas d’identifiant de mutation, la déduplication DVF n’est pas vérifiable.
Le rattachement utilise la position de la parcelle. Les diagnostics connus
décrivent les lignes renseignées du jeu et ne décrivent pas tout le parc.
La courbe existante représente les mois disponibles et ne mesure aucune
tendance annuelle. Les seuils règlent l’affichage. Ils ne mesurent pas la
représentativité des prix.

## Issue #36 · Qualité des données

Sur l’année complète, quatre secteurs sont vides, quatre ont de 1 à 9
ventes, neuf ont de 10 à 19 ventes et 53 en ont 20 ou plus. Les catégories
« Aucune donnée », « Très peu de données », « Données limitées » et
« Données plus nombreuses » décrivent ces groupes. Les catégories
s’appliquent séparément aux ventes et aux diagnostics valides. Elles sont
proposées pour validation et ne limitent pas l’accès aux chiffres.

Sur Marché, à partir de deux ventes, les médianes de prix et de surface
restent consultables. Pour une vente isolée, ces deux chiffres sont masqués
pour éviter de révéler le prix ou la surface d’une seule vente via
l’agrégat. Les effectifs restent visibles. Pour les petits groupes, les
anneaux annoncent des nombres absolus avec leur dénominateur. Un diagnostic
absent ne retire pas la vente des calculs de prix. La définition A à G
et la non-exhaustivité restent accessibles dans Sources et méthode.
Les seuils du lot 2 propres aux comparaisons par taille et aux écarts de
prix sur Statistiques sont conservés.

## Raccordement à Valometra Test

Le panneau donne la priorité aux agrégats D1 lorsqu’ils sont disponibles pour
la période choisie. Le seuil de 10 ventes de l’API D1 et ses règles d’éligibilité
restent applicables. En cas d’échec, le panneau utilise le jeu Valometra pour
les périodes qu’il couvre. Les aperçus et les analyses de la page Statistiques
s’appuient sur ce jeu et sont signalés comme tels lorsque le panneau affiche D1.
Les diagnostics énergétiques de D1 sont indisponibles. L’affichage des chiffres
ne dépend pas du chargement de Leaflet ou du fond IGN.
