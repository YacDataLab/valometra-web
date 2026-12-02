---
name: diagnostiquer-bug
description: Diagnostiquer et corriger un bug reproductible de Valometra, notamment filtres, carte IRIS, graphiques, estimation, données ou Worker. Utiliser lorsqu'un comportement observé diffère du résultat attendu ou qu'une régression apparaît.
---

# Diagnostiquer un bug Valometra

Lire AGENTS.md et le code du parcours concerné. Recueillir le comportement attendu, le comportement observé, les étapes de reproduction, la branche, le navigateur, les filtres et les données de l'exemple. Si des informations manquent, chercher d'abord dans l'issue, les captures et le dépôt.

Reproduire le défaut sur le code actuel avant de le corriger. Pour une interface, relever état initial, actions, résultat et capture ; vérifier aussi la console et les requêtes pertinentes. Pour un calcul, fabriquer un jeu minimal dont le résultat est calculable à la main. Distinguer symptôme, hypothèses et cause confirmée ; identifier le premier endroit où l'état diverge du résultat attendu.

Tracer le chemin des données et de l'état depuis la source jusqu'à l'affichage. Sur la carte Marché, examiner selon le cas `public/js/market.js`, `map.js`, `market-iris.js`, `iris.js`, `store.js`, les données de `public/data/` et les tests associés. Les ventes et les mutations DVF n'ont pas nécessairement le même grain ; vérifier avant toute conclusion statistique.

Corriger la cause avec le diff le plus ciblé possible et ajouter un test de non-régression qui échoue avant la correction lorsque c'est praticable. Vérifier les interactions voisines et les états vides. Si le défaut est visuel, confirmer sur navigateur aux tailles pertinentes, en comparant avec la référence jointe ; des tests unitaires seuls ne prouvent pas la fidélité visuelle.

Lancer les contrôles pertinents du dépôt, notamment `npm test` pour un changement de code et `npm run format:check` pour les fichiers couverts. Suivre la CI Python si elle est concernée. Ne pas supprimer un test ni dégrader une règle pour obtenir un succès.

Présenter reproduction, cause avec fichier ou preuve, correction, test de non-régression, contrôles réellement passés et limites. Si le bug ne peut pas être reproduit, l'indiquer et proposer l'observation minimale qui départagerait les hypothèses, sans annoncer une correction certaine.
