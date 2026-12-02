---
name: audit-visuel
description: Comparer visuellement une interface Valometra à une maquette, une capture de référence ou des critères UX, sur ordinateur et mobile. Utiliser après une refonte du dashboard, de la carte, des filtres, des graphiques ou avant de valider un lot visuel ou une PR.
---

# Auditer le rendu visuel Valometra

Lire AGENTS.md et identifier la branche, le commit, la page, les captures de référence et les critères de la tâche. Repérer le chemin d'accès à une version locale ou de prévisualisation et la date ou l'état des données. Si la référence n'est pas accessible, demander la capture indispensable tout en examinant le rendu disponible.

Ouvrir l'interface dans un vrai navigateur si l'environnement le permet. Capturer au minimum le même état fonctionnel sur ordinateur et mobile, en indiquant dimensions et zoom, après chargement du fond cartographique et des données. Prendre les mêmes étapes d'interaction sur la référence et la réalisation quand une démonstration interactive est disponible ; sinon, distinguer ce que la capture montre de ce qu'elle ne permet pas de vérifier.

Comparer de façon structurée : place et taille de la carte, panneau de gauche, alignements, typographie, couleurs, icônes, type de graphiques, densité, contrastes et lisibilité des rues. Pour la vue IRIS, examiner les bordures, le remplissage au clic et la transparence ; vérifier que le fond IGN reste lisible. Vérifier les états avant clic, après clic, changement d'IRIS, filtres, données insuffisantes, chargement, erreur, navigation clavier et petit écran. Ne pas considérer les anciens marqueurs de vente ou des filtres hérités comme acceptables si l'objectif de la refonte les exclut.

Pour chaque écart, consigner : référence, rendu actuel, endroit et état, gravité pour l'utilisateur, preuve par capture ou observation, correction attendue et façon de revérifier. Séparer défaut fonctionnel, écart esthétique et limite des données. Éviter les jugements vagues tels que « pas assez moderne » ; indiquer la différence observable.

Lancer les tests automatisés pertinents mais ne pas en déduire une conformité visuelle. Terminer par un verdict sur les critères d'acceptation de la tâche, les écarts classés par priorité, les captures comparables et les vérifications impossibles. Ne déclarer le lot visuel terminé que si les écarts bloquants sont corrigés et revérifiés.
