# Brand book: Shelfkeeper

Source of truth for colours, fonts and assets: `brand/brand.yaml`. Files in `brand/generated/` come from
`brandforge build .` and are never edited by hand (`brandforge check . --strict`).

**Name.** Shelfkeeper: it keeps a shelf of releases in order. The repository is `extension-publisher`; the display name
in text, pages and the interface is Shelfkeeper, one word, one capital.

**Tagline.** Every release in its place, ready to install.

**Mission.** The people who install a self-hosted tool find its current version and a plain install guide in one place.

**Vision.** Nobody asks which file is the latest one, or how to install it.

**Values.** Delete only what is provably ours; verify before writing; hold no signing key; say what is not built yet.

## Audience

The person who releases self-hosted tools and hands them to people who are not engineers. Not for: publishing to
browser stores, or signing releases.

## Voice

Plain, calm, exact. Name the file, the folder and the version; give each value to copy on its own line.

| Do | Do not |
| --- | --- |
| "Version 1.4.0 is in the folder. Two older files were deleted: ..." | "Success! Your files have been magically synced!" |
| "The signature does not match; nothing was written." | "Something went wrong." |
| Say "planned" for what is not built | Describe a plan as a feature |

## Mark

Three boxes on a shelf in a forest green rounded tile. The middle box is amber and tallest: the newest release. Each
box carries a label slot. Files in `brand/`: `logo-mark.svg` (full colour), `logo-mark-mono.svg` (one colour,
`currentColor`, no tile), `favicon.svg` (16 to 32 px, no label slots), `logo-full.svg` (lockup with the name).

- Clear space: about a quarter of the tile on every side.
- Minimum size: mark 16 px (use the favicon), lockup 160 px wide.
- Do not stretch, rotate, recolour, outline or add shadows; on dark backgrounds use the generated dark files.

## Motion

`brand/generated/animated.svg` (and `animated-dark.svg`): once, after a second, each box swells and settles in turn.
The first and the last frame are the full lockup, and under reduced motion nothing moves. Declared in `brand.yaml`
under the asset `animated`.

## Colour

Flat fills, no gradients. Every declared pair passes WCAG AA; `brandforge check` proves it.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| primary | `#0A6B4A` | `#4FD1A5` | links, buttons |
| accent | `#8A5300` | `#FFC857` | a rare highlight in text |
| mark-tile | `#0A6B4B` | same | the tile |
| mark-box, mark-mint | `#FFFFFE`, `#A7E3CB` | same | first box and shelf, third box |
| mark-amber | `#FFB627` | same | the middle box |
| paper, ink | `#F5F8F6`, `#13201B` | `#0F1714`, `#E6EFEB` | page background, body text |

Fonts: system fonts only; nothing is downloaded.

## Rights

The name and the artwork belong to EvoCASLab and are not covered by the code licence
(`brand/legal/all-rights-reserved.txt`). No trademark search has been made.
