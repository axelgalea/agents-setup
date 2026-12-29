# Without Python

Adapt these commands:

```sh
git cat-file -e "4f2c9e1^{commit}"                                  # commit exists
git rev-parse --is-shallow-repository                               # true => IDs are provisional
git diff --name-status -M 4f2c9e1 HEAD                              # once per review commit, never one folder
git grep -nE 'RN[-_]ORD[-_][0-9]+' -- ':!*SKILL.md' ':!*/skills/*'  # current working tree (docs, src, tests)
git log --all --full-history -m -p -G 'RN[-_]ORD[-_][0-9]+' \
  -- '*.md' '*.markdown' '*[tT]est*' '*[sS]pec*' \
  | grep -oE 'RN[-_]ORD[-_][0-9]+' | sort -u                        # deleted IDs in git history
git log --all --format=%B -E --grep='RN[-_]ORD[-_][0-9]+' \
  | grep -oE 'RN[-_]ORD[-_][0-9]+' | sort -u                        # IDs in commit messages
```

A diff limited to the module's folder shows a moved file as deleted and hides changes in its dependencies.
