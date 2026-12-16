---
id: B-261216-adopt-shared-theme-i18n
status: blocked
blocked_by: the shared extension library is still private in the HQ registry
area: web
priority: 0
size: s
requested: 2026-12-16
request: R-2611300041-e0c8
---

# Take the shared theme and words on the options page

Decision [0002](../decisions/0002-no-shared-ui-library-yet.md): no `@evocaslab/ui` yet; the light shared layer is the
evocaslab shared extension packages for theme and i18n.

## Done when

- The options page uses the shared theme (colour tokens, dark mode, contrast check) and the shared translator with
  English and Ukrainian texts, the package pinned by release tag.

## Update 2026-12-16

Built and green locally (types, lint, 8 tests): `pnpm add github:<owner>/<shared extension library>#v0.1.1`, an
`en`/`uk` locale file with a parity test, `startTheme` with a theme and language switch, the colour tokens in
`entrypoints/options/style.css`. The landing refused it: the privacy check fails because the library is `visibility:
private` in the HQ registry (15 findings, all its name in `package.json`, the lock file and the code), and this repo is
public. The work sits in the local worktree `.worktrees/shared-theme-i18n`, branch `feat/shared-theme-i18n` (commit
`7d43fe3`, not pushed). Unblock: the library passes `repos-public-ready` and the registry marks it public; then rebase
that branch on `main` and land it.
