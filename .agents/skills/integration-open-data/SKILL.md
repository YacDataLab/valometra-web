---
name: integration-open-data
description: Intégrer ou actualiser exclusivement des données ouvertes locales ou nationales pour Valometra, notamment DVF, BDNB, INSEE, IRIS ou zonages publics. Utiliser pour sélectionner une source, construire un import reproductible, vérifier licence, millésime, schéma, qualité et traçabilité.
---

# Intégrer une source open data

Lire AGENTS.md, `docs/dataviz-data.md`, `data-platform/` et les scripts d'import concernés. Définir l'usage utilisateur et le grain requis avant de télécharger. Identifier le producteur officiel, l'URL de diffusion, la licence et ses obligations de citation ou redistribution, le millésime, la date de publication, la couverture spatiale et temporelle, la fréquence d'actualisation et le format. Ne pas traiter une API commerciale ou une donnée privée comme open data ; sortir du périmètre de cette skill si elle est indispensable.

Inventorier le schéma réel et les valeurs manquantes ou masquées. Définir les clés, géométries, projections, types, unités et règles de déduplication. Pour DVF, préserver la distinction entre mutation, ligne, parcelle et local ; suivre les sources et empreintes déjà documentées. Pour chaque croisement, tester cardinalités, correspondance des millésimes géographiques et cas sans correspondance. Ne pas remplacer un inconnu par zéro.

Construire une ingestion reproductible depuis les sources versionnées ou les URL documentées, avec contrôle d'intégrité, validation de colonnes et remplacement atomique de l'artefact si pertinent. Conserver les archives lourdes hors `public/` ; n'y publier que les données utiles et autorisées. Évaluer taille téléchargée, mémoire, débit, confidentialité et coût avant d'ajouter un chargement client ou serveur. Ne pas déclencher de service payant sans autorisation.

Tester un petit jeu connu et les vraies sources quand elles sont accessibles : nombres de lignes et d'entités distinctes, doublons, dates extrêmes, champs absents, coordonnées invalides, valeurs masquées, cohérence des jointures et stabilité après réimport. Exécuter les tests Python et les contrôles de qualité prévus dans `.github/workflows/checks.yml`, puis `npm test` si la donnée publiée ou le code du site change. Documenter les sources, commandes de reproduction et limites dans les docs du domaine.

Livrer un tableau source/licence/version/couverture, les transformations exactes, les résultats des contrôles, le volume publié et les points non vérifiés. Si une source ne répond pas au besoin ou interdit l'usage envisagé, l'indiquer avant implémentation.
