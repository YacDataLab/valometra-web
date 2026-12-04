# Environnement de test Cloudflare : déploiement et retour arrière

## Périmètre et séparation

- Worker de test : `valometra-test`, protégé par authentification HTTP Basic.
- Base de test : `valometra-dataviz-test`, UUID `43d99d1c-d0d7-4320-bbb1-1c74e8b184ed`.
- Base de production : `valometra-dataviz`, UUID `e7416570-637e-4d9e-92d2-ecda6507b42d`.
- Le binding `DATAVIZ_DB` du Worker de test doit viser **uniquement** l'UUID de test.
- La copie initiale D1 est un **snapshot** par export/import SQL, pas une migration versionnée ni une synchronisation continue.

## Vérification avant déploiement

1. Sur une PR, GitHub Actions `Valometra checks` doit réussir : `build-and-test`, `Qualité Python` et `Playwright Marché (mobile et desktop)`.
2. Les tests navigateur exécutent un serveur local statique et interceptent les routes API : ils vérifient l'interface et les contrats de réponse, **pas** une connexion réelle à D1 distant.
3. Vérifier localement le binding de test généré :

   ```sh
   python3 scripts/build_cloudflare.py --test
   python3 scripts/build_cloudflare.py --verify-test-config dist/cloudflare/wrangler.json
   ```

4. Ne jamais utiliser un fichier Wrangler de production pour une commande `--remote` destinée à la base de test.

## Déploiement test

Une fois les contrôles de PR validés et la branche fusionnée dans `main`, le workflow `Valometra checks` déclenche `deploy-test` si la variable GitHub `VALOMETRA_PRIVATE_TEST_READY=true`. Le job reconstruit le Worker, valide le binding D1, puis déploie via Wrangler. Il vérifie que les ressources et routes API répondent HTTP 401 sans identifiants.

Le déploiement de production est **séparé**, uniquement manuel (`workflow_dispatch` avec `target=production`). Ne pas le déclencher pour une validation test.

Après déploiement, ouvrir le site de test avec les identifiants autorisés et vérifier dans Marché la sélection d'un secteur et une réponse `/api/dvf/sector`. Exemple de référence au 4 décembre 2026 : secteur `381850411`, période 2025-07-01 à 2026-06-30, `count=47`, `priceCount=4` (ces nombres changeront après actualisation D1). Vérifier que le Worker pointe toujours vers la base de test dans les paramètres Cloudflare.

## Retour arrière du code Worker (sans toucher à D1)

1. Identifier le dernier commit `main` déployé avec succès dans GitHub Actions et le commit fautif.
2. Préparer un `git revert <commit-fautif>` dans une **nouvelle branche** et ouvrir une PR. Si plusieurs commits sont concernés, examiner la plage et les dépendances avant de revenir en arrière.
3. Exécuter tous les contrôles CI et faire relire les changements, en particulier le binding D1.
4. Fusionner dans `main` : le job `deploy-test` redéploie automatiquement le code corrigé, si la variable de déploiement est activée.
5. Contrôler HTTP 401 sans authentification, le binding `DATAVIZ_DB`, les endpoints et les KPI avec authentification.

**Important :** un revert Git ne restaure **pas** les données D1. Ne jamais rediriger le Worker de test vers la base de production comme solution de secours.

## Retour arrière des données D1 de test

1. Avant tout import destructif, produire et conserver un export/snapshot vérifié de **la base de test** (schéma, index, données, volumes, empreinte), hors du dépôt et du site public.
2. En cas d'import défectueux, désactiver temporairement l'opération d'import et isoler la base de test. Vérifier les migrations et clés étrangères.
3. Préparer une **nouvelle base D1 de test** à partir du dernier export sain plutôt que d'écraser aveuglément une base distante existante.
4. Vérifier intégrité, effectifs des neuf tables et requêtes DVF de référence sur la nouvelle base.
5. Modifier le binding **de test uniquement** pour pointer vers la base restaurée, puis déployer et vérifier les parcours API. Conserver l'ancienne base pour diagnostic jusqu'à validation.
6. Si aucun export sain n'existe, **ne pas prétendre pouvoir restaurer** le snapshot : reconstruire à partir des sources versionnées et archives disponibles, puis revalider.

Le basculement de base nécessite une modification explicite du binding configuré dans `scripts/build_cloudflare.py` et ses tests : ne pas modifier uniquement les paramètres Cloudflare, car le déploiement suivant les écraserait.

## Critères de clôture

- CI PR verte, y compris Playwright mobile et desktop.
- Worker test déployé, protégé et lié exclusivement à D1 test.
- Parcours navigateur réel → API Worker test → D1 test vérifié.
- Procédures de déploiement, de revert code et de restauration des données documentées.
- Aucun déploiement production ni import D1 destructif pendant ces vérifications.
