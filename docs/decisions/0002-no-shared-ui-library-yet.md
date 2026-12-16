---
id: 0002-no-shared-ui-library-yet
status: proposed
date: 2026-12-16
---

# The options page stays without `@evocaslab/ui` for now

## Context

The maintainer wants one shared UI across apps (request of 2026-11-30). The shared library `@evocaslab/ui` is a set of
Vue components built on Vuetify: `vue` and `vuetify` are peer dependencies, and the consumer's Vite compiles the `.vue`
sources. This extension has one page, the options page: a list of entries, each with a few text fields, and a save
button.

## Considered options

| Option | For | Against |
| --- | --- | --- |
| Adopt `@evocaslab/ui` now | same look and the same accessibility work as the other apps | adds Vuetify (a large runtime plus its CSS and icon font) to a page of five fields; a bigger extension to review and sign; the library is installed from a GitHub tag, a second moving part for the release flow |
| Stay on plain Vue and native elements | small, easy to audit; the extension holds secrets, so less code is better | the page looks different from the other apps until the theme is shared |
| Share the lighter layer first: the shared `theme` and `i18n` packages for extensions | colours, dark mode and English/Ukrainian come from the same source as other extensions, with no UI framework | not the full component set |

## Decision

Keep plain Vue and native, labelled form elements. Do not add `@evocaslab/ui` or Vuetify yet. Take the shared colours
and words from those packages when the options page gets its first real screen; that is the
low-cost part of "one shared UI" for an extension.

## What would change this

- The page grows past a form: dialogs, tables, a log view, or a second page that needs the library's components.
- `@evocaslab/ui` offers a build without Vuetify, or a measured extension size under an agreed budget.
- The maintainer decides the same look matters more than the size.

Then adopt it by pinning a release tag, as the library's README says.
