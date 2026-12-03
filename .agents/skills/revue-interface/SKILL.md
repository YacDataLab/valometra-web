---
name: revue-interface
description: Revoir une interface Valometra après refonte ou ajout de panneau en comparant maquette, parcours utilisateur, interactions, accessibilité clavier, thèmes et rendu desktop/mobile. Utiliser Playwright pour les tests navigateur, captures et régressions quand la page locale ou de prévisualisation est accessible.
---

# Revue d'interface avec Playwright

Lire AGENTS.md, l'issue, les critères d'acceptation, la maquette et le code de la page. Distinguer les exigences visuelles de l'image des comportements décrits par l'utilisateur. Relever URL et commit testé, dimensions de la référence et état des filtres ou de l'IRIS. Si la référence est une capture statique, ne pas inventer son comportement interactif.

Inspecter l'outillage navigateur du dépôt avant d'ajouter une dépendance : `tests/iris-dashboard.browser.mjs` utilise Playwright, avec `PLAYWRIGHT_MODULE`, `PLAYWRIGHT_CHROMIUM`, `VALOMETRA_URL` et `VALOMETRA_CAPTURES` configurables. Ce test n'est pas lancé par `npm test` ; vérifier l'environnement, démarrer une instance locale ou utiliser la prévisualisation autorisée, puis exécuter le scénario Playwright adapté. Ne pas affirmer l'avoir exécuté si navigateur, serveur ou tuiles IGN ne sont pas accessibles.

Comparer desktop (dont 1440 px) et mobile (dont 390 px), dans les deux thèmes si présents : place de la carte, panneau, hiérarchie, typographie, couleurs, icônes, type de graphe, espacement, débordements, contrastes et lisibilité des rues. Capturer des états identiques avant/après sélection, panneau ouvert/fermé, données absentes et erreur. Vérifier qu'un clic IRIS sélectionne une seule zone et synchronise KPI et graphiques, sans anciens gros marqueurs ou filtres inutiles si la tâche demande leur suppression.

Avec Playwright, tester les interactions réelles, chargement asynchrone, console, navigation clavier et focus visible ; vérifier noms accessibles, ordre de lecture, alternatives textuelles des graphiques et absence de piège clavier. Les assertions fonctionnelles complètent les captures ; la comparaison visuelle demande aussi une revue humaine des images. Ne pas transformer une variation des tuiles ou données en succès automatique ni en échec non expliqué. Réutiliser les jetons de `design/` et les conventions de `public/brand/tokens.css` seulement si la tâche conserve la charte ; une refonte explicitement demandée peut les faire évoluer.

Classer les écarts par gravité et les relier à des critères vérifiables. Donner pour chacun capture ou reproduction, résultat attendu, résultat observé et correction proposée. Exécuter `npm test` pour toute modification de code et mentionner séparément les scénarios Playwright effectivement passés, les tailles vérifiées et les contrôles non réalisés.
