---
name: gerer-worktree
description: Préparer, retrouver, synchroniser ou nettoyer un Git worktree Valometra pour isoler une tâche ou une PR. Utiliser quand plusieurs branches ou dossiers de travail coexistent, avant de changer de branche, faire un pull, reprendre une tâche ou supprimer un worktree.
---

# Gérer les worktrees Valometra

Commencer par identifier le dépôt réel, son remote, le dossier actif, la branche et les modifications locales : `pwd`, `git status -sb`, `git remote -v`, `git worktree list`. Sur le PC habituel, les chemins peuvent inclure `/home/guigui/valometra-web` et des worktrees voisins ; vérifier leur existence à chaque session. Ne jamais supposer que le dossier courant est sur `main`.

Avant de créer un dossier pour une tâche, vérifier que le nom de branche et le chemin sont libres ; partir d'une référence de base à jour. Exemple à adapter depuis le dépôt principal :
```bash
git fetch origin main
git worktree add -b feature/ma-tache ../valometra-ma-tache origin/main
git -C ../valometra-ma-tache status -sb
```
Ne pas déplacer ni effacer les modifications existantes. Si la branche existe, examiner le worktree qui la détient au lieu de recréer ou forcer sa référence.

Pour une mise à jour, annoncer explicitement quelle branche et quel worktree seront modifiés. `git pull` met à jour la branche courante de ce dossier, pas tous les worktrees. Préférer `git pull --ff-only` lorsqu'une avance rapide est attendue ; si elle échoue, inspecter la divergence et demander une décision avant merge, rebase ou reset. Ne pas intégrer `main` dans une branche fonctionnelle par simple effet secondaire d'une mise à jour.

Pour le nettoyage, confirmer que le travail est intégré ou conservé ailleurs, que le worktree est propre et que le chemin visé est exact :
```bash
git worktree list
git -C ../valometra-ma-tache status -sb
git worktree remove ../valometra-ma-tache
```
Ne pas utiliser `--force`, `reset --hard`, `clean -fd` ou supprimer le dossier à la main pour contourner un état sale. Supprimer une branche seulement après contrôle de son contenu et de son intégration.

Rapporter les chemins, branches et HEAD avant/après, ainsi que tout travail préexistant laissé en place. Ne pas déclencher de push, PR ou déploiement sans la demande correspondante ; suivre aussi les règles du dépôt.
