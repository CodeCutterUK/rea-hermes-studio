## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical five-role triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` + `docs/adr/` at repo root). See `docs/agents/domain.md`.

## Working in this repo

- New dev work (features, fixes, docs) happens in a git worktree under `.worktrees/`, never on the main checkout. Create one with `git worktree add -b <branch> .worktrees/<branch with / replaced by ->  main`, for example `.worktrees/fix-chat-history`.
- `.worktrees/` is gitignored. Keep the main checkout on `main`.
- Merging into `main` needs the owner's approval.
