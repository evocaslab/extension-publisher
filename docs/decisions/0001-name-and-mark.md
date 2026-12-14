---
id: 0001-name-and-mark
status: proposed
date: 2026-12-14
---

# The name Shelfkeeper and its mark

## Context

The publisher serves several tools, not one extension, and is meant to be public. The repository name
`extension-publisher` describes one job and reads as a generic word.

## Considered options

| Option | For | Against |
| --- | --- | --- |
| Keep `extension-publisher` as the display name | nothing to rename | ties the tool to extensions; no picture of its own |
| Shelfkeeper, three boxes on a shelf | says "keeps releases in order" without naming one kind of tool | no trademark search made |

## Decision

The display name is Shelfkeeper (the maintainer's choice, 2026-12-14); the repository keeps its name. The mark is a
proposed draft: three boxes on a shelf, the amber middle one the newest release ([`brand/`](../../brand/brand.yaml)).

## Consequences

Texts and pages use the name. If the mark is rejected, replace the SVG masters in `brand/`, rebuild, and replace the
copies in `docs/site/`.
