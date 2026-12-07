# Valometra : développement local et tests D1

État vérifié le 7 décembre 2026. Cette procédure concerne **l'environnement Test**, jamais la production.

## Architecture

```text
Navigateur → http://127.0.0.1:18759 (frontend + proxy local)
           → https://valometra-test.valometra-grenoble.workers.dev
           → binding DATAVIZ_DB → D1 valometra-dataviz-test
```

Le frontend appelle des URL relatives, par exemple `/api/dvf/coverage` et `/api/dvf/sector?sector=381850411&from=2025-07-01&to=2026-06-30`. Le proxy reçoit ces requêtes, transmet l'authentification Basic au Worker Test et renvoie la réponse JSON. CORS ne bloque pas la requête navigateur → proxy car elle est de même origine. Le binding est la connexion interne du Worker à D1.

## Fichiers et démarrage (machine de validation)

- Worktree isolé : `/home/guigui/valometra-local-test` (branche `chore/local-test-validation`).
- Proxy : `.sites-runtime/local_test_proxy.py`, écoute **uniquement** sur `127.0.0.1:18759`.
- Tests Playwright réels : `.sites-runtime/real_d1_playwright.mjs`, `real_d1_kpi_playwright.mjs`, `real_d1_ui_playwright.mjs`.
- Playwright installé dans `/home/guigui/valometra-check-browser`.

**Important :** `.sites-runtime/` est ignoré par Git. Ces scripts sont locaux, non versionnés, et ne seront pas disponibles sur un autre ordinateur tant qu'ils ne seront pas intégrés explicitement au dépôt.

Depuis le worktree de validation, démarrer le proxy si nécessaire :

```bash
cd /home/guigui/valometra-local-test
python3 .sites-runtime/local_test_proxy.py
```

Dans un autre terminal, ouvrir `http://127.0.0.1:18759/#market`.

## Test E2E authentifié

Ne jamais copier le mot de passe dans le dépôt, un fichier, un log ou un message. Le compte Test `guillaume` et celui de `yacine` possèdent des mots de passe distincts. La commande suivante utilise seulement le compte `guillaume` :

```bash
read -rsp "Mot de passe Guillaume : " VALOMETRA_TEST_PASSWORD; echo
export VALOMETRA_TEST_PASSWORD
node /home/guigui/valometra-local-test/.sites-runtime/real_d1_ui_playwright.mjs
unset VALOMETRA_TEST_PASSWORD
```

Le test clique réellement sur le secteur `381850411`, vérifie le prix médian et le nombre de transactions, change la période et contrôle la nouvelle réponse D1. Aucune API simulée.

## Résultats de référence observés le 7 décembre 2026

| Secteur 381850411 | 2021-07-01 → 2026-06-30 | 2025-07-01 → 2026-06-30 |
| --- | ---: | ---: |
| Transactions | 258 | 47 |
| Prix médian au m² | 2 863,89 € | 2 506,78 € |

Sur la période complète, 32 transactions sont exploitables pour les prix ; les tranches de prix `[9,17,6,0,0]`, les tranches de surfaces `[19,2,7,3,1]` et les 258 transactions mensuelles cumulées sont cohérentes. Ce sont des **observations de test**, pas des valeurs immuables : elles changeront si D1 Test est actualisée.

Réponses observées : `/api/dvf/coverage` 200, `/api/dvf/sector` 200, `/api/dvf/grenoble` 200. Tests de sélection sur carte et de changement de période réussis.

## Diagnostic rapide

- `401` : identifiants absents ou refusés.
- `403` : accès interdit. Dans cette configuration, l'agent HTTP Python par défaut était bloqué par Cloudflare ; le proxy local a été adapté avec un en-tête `User-Agent` compatible.
- `502` : proxy incapable de joindre le Worker.
- Si le frontend s'affiche mais pas les KPI, vérifier les réponses réseau de `/api/dvf/*`, la période et les données de couverture.

## Avant toute PR

Développer dans une branche dédiée, exécuter les tests locaux, vérifier le Worker/D1 Test, puis ouvrir une PR et attendre les contrôles CI. Ne jamais modifier les bindings de production pour faciliter les tests. Les scripts temporaires doivent être revus, généralisés et sécurisés avant une éventuelle intégration dans le dépôt partagé.
