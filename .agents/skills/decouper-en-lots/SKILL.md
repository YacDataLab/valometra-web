---
name: decouper-en-lots
description: Découper une issue, une refonte de dashboard, une nouvelle couche cartographique ou un KPI Valometra en lots indépendants avec critères d'acceptation et démonstration. Utiliser avant de coder quand la demande mêle interface, données, statistiques ou déploiement.
---

# Découper une tâche Valometra

Lire l'issue, les références visuelles, AGENTS.md et les fichiers concernés. Distinguer comportement existant, objectif et inconnues ; ne pas présenter une hypothèse comme un fait. Pour une refonte, comparer l'écran et les interactions actuels à la référence avant de définir le premier lot.

Produire des lots ordonnés dont chacun livre un comportement observable. Pour chaque lot, préciser :
- résultat visible par l'utilisateur et limites explicites ;
- fichiers ou zones probables, dépendances de données et prérequis ;
- critères d'acceptation vérifiables, dont les cas vides, erreurs et interactions ;
- tests ciblés, essai navigateur, mobile et captures si la carte ou l'interface change ;
- condition de passage au lot suivant.

Ne pas prétendre avoir livré une refonte si le lot conserve encore l'ancien écran. Si le besoin exige une carte centrale et des graphiques dynamiques à gauche, placer cette structure et les interactions minimales dans le premier lot visible, ou annoncer explicitement une étape préparatoire sans livrable visuel. Éviter les filtres hérités qui n'ont plus de rôle dans le parcours demandé. Si une sélection IRIS doit se faire seulement par clic, ne pas introduire d'autre mode de sélection.

Pour les indicateurs, séparer définition et validation des sources, calculs, puis affichage, tout en définissant ce que l'utilisateur peut vérifier à chaque jalon. Préserver la provenance, la période, le grain des mutations et les limites statistiques.

Livrer un tableau de lots court, avec critères précis et ordre justifié. Demander une décision uniquement si une donnée indispensable manque ; poursuivre ce qui peut être cadré. Cette skill planifie le travail : ne modifier le code que si la demande le prévoit.
