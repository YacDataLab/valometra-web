---
name: kpi-immobilier
description: Concevoir, implémenter ou contrôler un indicateur immobilier Valometra à l'échelle d'un IRIS, d'une commune ou de Grenoble entier. Utiliser pour un prix médian au m², un volume de ventes, une évolution, une surface médiane ou tout autre KPI fondé sur les données du marché.
---

# KPI immobilier vérifiable

Lire AGENTS.md, le parcours utilisateur et les fichiers de données réellement utilisés. Repérer le KPI existant, s'il y en a un, dans `public/js/iris-dashboard.js`, `public/js/market-iris.js`, `public/js/market.js`, `public/js/format.js` ou l'import DVF selon le cas. Ne pas assimiler sans vérification le jeu `public/data/market.json` à l'ensemble des mutations importées dans `data-platform/`.

Avant de calculer, écrire la fiche du KPI : question utilisateur, définition de la population, source et millésime, unité, période, grain de la donnée, échelle géographique, filtres, exclusions, formule, dénominateur, valeurs absentes, seuil de fiabilité et exemple calculé à la main. Distinguer une mutation DVF, ses lignes, ses locaux et les ventes publiées : un prix de mutation multi-locale ne peut être attribué à chaque ligne. Ne jamais fabriquer une série historique ou une colonne absente.

À chaque échelle, vérifier les identifiants et le rattachement : point dans polygone et codes pour les IRIS, code commune pour les communes, agrégation sans double compte pour Grenoble. Sur une évolution, comparer des périodes et populations définies de façon cohérente ; distinguer variation observée et tendance fiable. Masquer un résultat non calculable et afficher « données insuffisantes » plutôt qu'un chiffre trompeur. Afficher avec le KPI la période, le nombre d'observations utilisables, sa source et ses limites utiles.

Tester des cas indépendants dont le résultat est connu : doublons, mutation multi-locale, données manquantes, coordonnées hors zone, valeur nulle, seuil de faible effectif, changement de période et de filtre. Contrôler que la valeur visible correspond exactement à la population et à la zone sélectionnées. Lancer les tests pertinents du dépôt et vérifier le rendu réel de l'interface si elle change.

Livrer définition, provenance, formule, nombre de ventes retenues ou exclues, fichiers touchés, résultats des contrôles et limites. Si la donnée ne permet pas un KPI honnête, proposer la définition ou la source supplémentaire nécessaire sans afficher d'estimation inventée.
