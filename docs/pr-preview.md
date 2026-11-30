# Preview Cloudflare par PR

La Preview utilise la version statique de Valometra, générée depuis le commit de
tête de la PR. Elle ne charge aucun Worker applicatif, aucune liaison D1 et
aucune identité. Les fichiers des anciennes pages privées sont exclus par le
build statique. Le Worker de test de main et la production gardent leurs
workflows actuels.

## Activer le pilote

1. Utiliser un compte Cloudflare **dédié aux previews**, sur Workers Free,
   sans offre payante ni liaison vers les données de production. Activer son
   sous-domaine `workers.dev`. En cas de demande de souscription payante ou de
   moyen de paiement, laisser le pilote désactivé.
2. Créer dans **GitHub → Settings → Environments** l’environnement
   `cloudflare-pr-preview`. Activer **Required reviewers** avec un
   mainteneur, **Prevent self-review**, et désactiver le contournement par les
   administrateurs. Vérifier ces protections avant d'ajouter des identifiants.
   Si elles sont indisponibles, laisser le pilote désactivé.
3. Dans cet environnement uniquement, ajouter les secrets
   `PREVIEW_CLOUDFLARE_ACCOUNT_ID` et `PREVIEW_CLOUDFLARE_API_TOKEN`.
   Autoriser **Workers Scripts Edit** sur le seul compte dédié. Ajouter la
   variable d’environnement `PREVIEW_CLOUDFLARE_SUBDOMAIN` contenant le label
   du compte, sans `.workers.dev`. Les secrets de test et de production
   restent hors de cet environnement.
4. Activer la variable de dépôt `VALOMETRA_PR_PREVIEW_ENABLED=true` dans
   **Settings → Secrets and variables → Actions → Variables**.
   Relancer tous les jobs du run de la PR si elle est déjà ouverte.
5. Examiner le diff de la PR, notamment le workflow et les scripts, avant
   d’approuver `preview-deploy`. Approuver uniquement le commit attendu.
   Les forks exécutent les contrôles habituels, sans publication ni secrets
   de Preview. Le build et Playwright s’exécutent hors de l’environnement
   Cloudflare, avec un jeton GitHub en lecture seule.

## Vérifier et nettoyer

Dans **Actions → Valometra checks**, ouvrir l’exécution de la PR. Les contrôles
existants doivent réussir avant la préparation de la Preview. Après approbation,
le job `preview-deploy` ajoute au résumé un lien de forme
`https://valometra-pr-<numéro>.<sous-domaine>.workers.dev/?sha=<commit>`.
Playwright vérifie que le site sert bien le marqueur du commit, puis vérifie
l’accueil dans Chromium. Le résumé du job donne le résultat et l’artefact
`preview-playwright` contient le rapport HTML. Le rapport est conservé sept
jours.

La Preview est publique pour toute personne qui connaît son adresse. L’en-tête
`X-Robots-Tag: noindex, nofollow` décourage l’indexation. N’y déployer que des
données destinées à être publiques. L’adresse de base est réutilisée à chaque
nouveau commit de la même PR. Le paramètre `sha` indique la version attendue,
et le marqueur servi par le site permet de vérifier la version effective.

À la fermeture de la PR, attendre la fin de ses exécutions, puis supprimer
uniquement le Worker correspondant `valometra-pr-<numéro>` dans le compte
dédié. Vérifier le nom et le compte avant suppression. Cette suppression est
manuelle et le pilote n'alloue aucun nouvel environnement payant.
