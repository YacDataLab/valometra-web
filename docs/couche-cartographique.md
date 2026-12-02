# Couche cartographique de Marché

La carte est limitée à Grenoble. Leaflet affiche le Plan IGN et les 70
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
