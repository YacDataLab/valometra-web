---
name: preparer-issue
description: Transformer une idée Valometra en issue GitHub exploitable, avec besoin utilisateur, périmètre, données, dépendances et critères d'acceptation. Utiliser avant d'ouvrir ou de réécrire une issue sur la carte, les KPI, l'estimation, l'accessibilité ou une source open data.
---

# Préparer une issue Valometra

Lire AGENTS.md, les documents et issues pertinents, puis examiner le code concerné pour distinguer l'existant du comportement demandé. Recueillir le problème utilisateur, la situation où il apparaît et le résultat attendu ; ne pas inventer des colonnes, des API, des captures ou une faisabilité non démontrée.

Rédiger une issue avec :
- titre centré sur le résultat utilisateur et contexte du besoin ;
- périmètre à réaliser, états vides et erreurs, et limites explicites ;
- sources de données, grain, millésime et fiabilité si un indicateur est impliqué ;
- interactions et maquettes de référence si une interface est impliquée ;
- critères d'acceptation observables, chacun vérifiable par test ou démonstration ;
- dépendances, questions bloquantes et vérification prévue.

Pour la carte Marché, préciser si les IRIS se sélectionnent par clic, ce qui doit changer dans le panneau, et ce qui arrive à la carte, aux graphiques et aux filtres après sélection. Si l'utilisateur fournit une image, relever les écarts de structure, hiérarchie, styles et comportements avec l'interface actuelle ; ne pas écrire « fidèle à la maquette » sans critères observables.

Ne pas gonfler une issue avec des solutions techniques imposées sans preuve. Si plusieurs livrables indépendants sont demandés, proposer un découpage et des liens entre issues ; utiliser la skill `decouper-en-lots` si elle est disponible. Présenter un brouillon complet avant publication lorsque l'utilisateur demande d'abord une revue. Ne créer ou modifier l'issue externe que lorsque la demande l'autorise.
