# Development flow

Kind: tool. The pinned checker is in [`dev-flow.toml`](../dev-flow.toml); the path is the model in
[architecture/dev-flow](architecture/dev-flow/atlas.yaml). Change them together with the hooks, recipes or workflows
they describe.

| Tier | When | What runs |
| --- | --- | --- |
| T0 | commit | the prek hooks |
| T1 | push | none |
| T2 | landing | `just q-check` on the branch merged with `origin/main`; `check.yml` on a pull request |
| T3 | after the merge | `check.yml` on push to `main`; `pages.yml` publishes `docs/site/` |
| T4 | periodic | none |

## Release

`just release <version>` checks a clean, pushed `main`, the version in `package.json`, a `## [<version>]` section in
`CHANGELOG.md` and the gate, then creates the tag `v<version>` locally. It never pushes. A pushed tag runs
`release.yml` (a GitHub release with a source archive), so the maintainer pushes it by hand.
