---
id: B-261216-build-tsconfig-not-found
status: todo
area: web
priority: 10
size: s
requested: 2026-12-16
---

# `pnpm build` fails on main: tsconfig not found in the Vue transform

`pnpm build` (`wxt build`) stops on `entrypoints/options/App.vue` with
`[TSCONFIG_ERROR] Failed to load tsconfig '../../.wxt/tsconfig.json': Tsconfig not found`, although `.wxt/tsconfig.json`
exists after `wxt prepare`. Seen on a clean `origin/main` (2026-12-16), so the gate (types, lint, tests) does not catch it.

## Done when

- `pnpm build` and `pnpm build:firefox` pass on a clean checkout, and the gate runs the build.
