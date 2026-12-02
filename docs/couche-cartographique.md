# Couche cartographique de Marché

La carte est limitée à Grenoble. Leaflet superpose au fond sombre OpenFreeMap les 70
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

## Fond sombre · correctif 1.1

Le style vectoriel Dark d’OpenFreeMap est ajusté directement dans le moteur
cartographique. La palette distingue les surfaces urbaines, les routes,
les bâtiments et les secteurs. Le remplissage de survol est temporaire, celui
de la sélection est prioritaire. Les données de fond proviennent
d’OpenStreetMap, avec attribution rendue sur la carte.

La couche de fond se charge indépendamment des secteurs. Elle utilise
MapLibre GL JS 5.24.1 (BSD-3-Clause) et son adaptateur Leaflet 0.1.4 (ISC).
Les fichiers CDN sont épinglés par version et intégrité. Le service de
tuiles OpenFreeMap ne demande ni clé ni compte. Le rendu vectoriel nécessite
WebGL. Si le fond échoue, l’interface affiche son message existant et les
secteurs Leaflet restent utilisables.
