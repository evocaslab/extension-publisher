# Instructions for AI agents

Shelfkeeper (repository `extension-publisher`) is a planned browser extension that copies signed releases of
self-hosted tools, browser extensions first, from GitHub into Nextcloud folders. The design is
[docs/design/publisher.md](docs/design/publisher.md); read it before changing behaviour. The name, the mark and the
colours are in [docs/brand.md](docs/brand.md).

## Rules

- Keep it simple: the smallest change that solves the task, no refactoring outside its scope.
- Never edit on `main`: work in a branch inside a worktree (`git worktree add -b <type>/<name> .worktrees/<name>
  origin/main`). Commits are Conventional Commits.
- Run `just q-check` before calling a change done. Never `--no-verify` or `SKIP=`; fix a failing hook at its cause.
- WIP is committed and pushed to the work branch too. An unlanded or WIP branch merges origin/main first, then
  continues, and lands only by the dev flow; never a hand-written push to `main`.
- Changelog: a user-visible change adds a line under `## [Unreleased]` in `CHANGELOG.md` in the same commit.
- Change files with the Edit and Write tools, not `sed -i` or heredocs through the shell.
- Never commit a secret (the gitleaks hook stops it); a real hit is rotated, never allowlisted.
- The publisher never signs and never holds a private key; it only verifies.
- The cleanup rule deletes only names that match `<package>-<semver>.zip(.sig)` exactly; any change to it comes with
  tests.
- Keep `ARCHITECTURE.md` current when a part, store or external system is added or removed.
- This repository is meant to be public: no private names, hostnames, accounts or links to private repositories.

## Dev flow

dev-flow: tool

The flow is in [docs/dev-flow.md](docs/dev-flow.md) and `dev-flow.toml`; the model is `docs/architecture/dev-flow`.
Change them with the hooks, recipes or workflows they describe.

- T0 commit: the `prek` hooks (`.pre-commit-config.yaml`), run by `git commit`. T1 push: none. T2 landing:
  `just q-check` on the branch merged with `origin/main` (`check.yml` runs the same on every pull request). T3 main:
  `check.yml` again on push; `pages.yml` publishes `docs/site/`. T4 nightly: none.

## Tasks live in HQ

This repo keeps no `docs/backlog/B-*.md` files: its tasks live in HQ's backlog (`backlog_repo.source = hub`,
exported at `8d9a5c63a494ecaf52bc6fa16fec1452a579fd1f`). Pick, claim, note, file and close them with the `hq` MCP (`backlog_next`,
`backlog_file`, `backlog_done`) or `hq backlog`; the `no-backlog-files` hook refuses an item file. The old
text of an item: `git show 8d9a5c63a494ecaf52bc6fa16fec1452a579fd1f:docs/backlog/<id>.md`. Practice: `tasks-in-hq` in HQ's
`practices/` (no link: HQ is private and this file may be public).
