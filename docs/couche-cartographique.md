# Couche cartographique de Marché

La carte est limitée à Grenoble. Leaflet superpose au fond sombre du Plan IGN les 70
polygones de `data/iris-grenoble-carte.geojson`, issus du découpage IGN 2022.
Le fichier fournit un code et une géométrie par secteur, sans nom de quartier.
L’interface utilise donc « Secteur » suivi du code publié.

`map.js` distingue le secteur pointé du secteur sélectionné. Le survol et le
focus clavier ouvrent un aperçu temporaire, sans modifier le panneau.
La sortie du pointeur, la perte du focus, Échap et le déplacement de la
carte ferment cet aperçu. Un clic, un appui ou l’activation clavier sélectionne
le polygone. Sur un écran tactile, l’appui affiche aussi l’aperçu.
Le bouton Retour à Grenoble efface la sélection et replace le focus sur le
secteur précédemment sélectionné.

Le lien « Voir les prix en détail » envoie le code du secteur, les dates et
les filtres compatibles à la page Statistiques déjà en place. `store.js`
partage l’affectation des lignes aux contours entre les deux vues.
[Indicateurs et sources](kpi-immobilier.md).


## Issue #36 · provenance et diagnostic

| Repère | Plan IGN clair · raster | OpenFreeMap sombre avant | Plan IGN vectoriel sombre |
| --- | --- | --- | --- |
| Rues et avenues | Routes et odonymes inclus dans les pixels aux échelles prévues | Routes et couche `highway_name_other` ; contraste initial insuffisant | Odonymes IGN abrégés et développés, halo sombre |
| Quartiers et localités | Toponymes intégrés au plan | Couches génériques `place_*` | Couches IGN de localités et quartiers, sans lien d’identité avec les secteurs statistiques |
| Parcs et espaces naturels | Surfaces et noms cartographiques | Surfaces de couverture, pas de couche dédiée aux libellés de parcs | Surfaces de végétation et toponymes d’occupation du sol de l’IGN |
| Eau | Surfaces et noms | Eau et toponymes présents | Surfaces, réseaux et toponymes IGN, bleus distincts |
| Bâtiments | Empreintes à grande échelle | Couche `building` | Couches bâties IGN et leurs géométries d’origine |
| Transports, lieux utiles et symboles | Pictogrammes intégrés au raster | Réseau ferré, sans couches de points d’intérêt ni de pictogrammes de transport dans le style inspecté | Couches bâties et ferrées, pictogrammes et toponymes officiels lorsque disponibles |

L’ancien fond clair était le WMTS raster `GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2`
de l’IGN. Le fond sombre avant correction utilisait le style Dark
d’OpenFreeMap, 47 couches. Le correctif habille les 428 couches du style
`gris.json` de `PLAN.IGN` sans jeter les filtres, symboles ou géométries.
Ses libellés conservent leurs plages de zoom officielles. L’ordre relatif
des symboles est conservé et ils sont dessinés au-dessus des remplissages.
Leaflet garde les contours, les événements, les aperçus et les contrôles.
La variante vectorielle et la carte raster peuvent différer par la
généralisation, le placement et la collision des libellés à zoom égal.

MapLibre GL JS 5.24.1 (BSD-3-Clause) et son adaptateur Leaflet 0.1.4 (ISC)
étaient déjà utilisés. Le style, les tuiles, les glyphes et les pictogrammes
sont chargés depuis la Géoplateforme IGN, sans clé. Le coût réseau du style
IGN est supérieur à celui du style OpenFreeMap. Le fond se charge sans
bloquer les secteurs. En cas d’échec de WebGL ou du service, les interactions
Leaflet restent disponibles sans fond détaillé.

[Documentation officielle du Plan IGN vectoriel](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/tutoriels-api/maplibre/).
