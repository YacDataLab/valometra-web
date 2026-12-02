---
name: couche-cartographique
description: Ajouter, modifier ou contrôler une couche géographique sur n'importe quelle carte Valometra, notamment IRIS, inondation, parcelles ou équipements. Utiliser pour les données SIG, le rendu des polygones, les légendes, l'interaction au clic et la lisibilité mobile.
---

# Couche géographique Valometra

Lire AGENTS.md, la carte visée, la source géographique et ses conditions d'usage. Repérer le moteur cartographique et les couches déjà présentes : actuellement `public/js/map.js` et Leaflet pour la carte Marché. Vérifier les autres écrans avant de leur appliquer cette organisation. Noter territoire, date, licence, système de coordonnées, géométrie, précision, éventuels champs masqués et taille des fichiers.

Contrôler la validité des géométries, leur projection vers le référentiel attendu par la carte, le sens des coordonnées, les limites géographiques et les jointures par identifiants. Tester quelques entités aux frontières et les objets non rattachables ; ne pas relier un bâtiment à un IRIS par simple proximité si la donnée ne le justifie pas. Si une couche de risque d'inondation est utilisée, afficher son type, sa source et son millésime ; ne pas confondre zonage réglementaire, aléa et présence d'eau.

Définir l'ordre des couches, les états visibles et la légende : contour, survol, sélection, absence de donnée et superpositions. Pour les IRIS de Grenoble, garder les rues et libellés du Plan IGN lisibles ; employer des contours discernables et un remplissage nul ou assez transparent, avec mise en évidence de la zone sélectionnée. Préserver la sélection par clic quand la tâche le demande ; ne pas introduire de sélection par filtre ou tableau sans instruction contraire. Assurer clavier et libellés accessibles lorsque la géométrie est interactive.

Vérifier chargement, erreur, navigation et performances sur desktop et mobile ; tester le comportement après zoom, déplacement et changement de couche. Avec un navigateur, relever captures avant et après interaction et vérifier les tuiles effectivement chargées. Ajouter des tests ciblés sur géométrie, jointures et état de sélection ; lancer `npm test` pour tout changement applicatif.

Rapporter source et licence, projection, règle de jointure, comportement visuel, interactions vérifiées, tests et limites. Ne pas publier des données à licence ou fraîcheur incertaine sans les documenter.
