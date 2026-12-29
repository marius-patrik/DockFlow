# Setup modal + panel menu redesign

Patrik verdict (relayed 2026-12-27): the Setup surface and the panel
menu (Explorer / Source Control / … list) look ugly. Redesign both to
production commercial polish.

## Surfaces

- **Setup**: `SetupChecklist` (welcome surface, Help centre, and the
  Setup dialog from `SetupStatusElement`). One shared component; the
  dialog chrome in `SetupStatusElement` matches it.
- **Panel menu**: the pinned-list sidebar element in
  `shell-elements.tsx` (`PinnedListElement`, sidebar region) — the
  Explorer / Source Control / Repository / … rows.

## Contract: customisation layers, not hardcoding

Every painted dimension/colour is a theme var with a stock default in
`src/index.css`, registered in `src/lib/theme-registry.ts` (groups
`Setup` and `Panel menu`) so the theme editor exposes it and profile
layers can pin it as data. No profile special-case components or
branches. Defaults chain into the palette (`--card`, `--primary`,
`--accent`, `--border`, `--muted-foreground`, `--shadow-*`) so every
theme/profile recolours both surfaces.

Setup vars: `--setup-width`, `--setup-radius`, `--setup-padding`,
`--setup-gap`, `--setup-background`, `--setup-border`,
`--setup-shadow`, `--setup-title-size`, `--setup-progress-height`,
`--setup-progress-background`, `--setup-progress-fill`,
`--setup-row-radius`, `--setup-row-padding-x`, `--setup-row-padding-y`,
`--setup-row-gap`, `--setup-row-hover-background`,
`--setup-row-next-background`, `--setup-row-next-border`,
`--setup-chip-size`, `--setup-chip-radius`, `--setup-chip-background`,
`--setup-chip-foreground`, `--setup-chip-done-background`,
`--setup-chip-done-foreground`.

Panel-menu vars: `--panel-menu-row-height`, `--panel-menu-row-gap`,
`--panel-menu-row-radius`, `--panel-menu-row-padding-x`,
`--panel-menu-icon-size`, `--panel-menu-font-size`,
`--panel-menu-hover-background`, `--panel-menu-active-background`,
`--panel-menu-active-foreground`, `--panel-menu-active-indicator`,
`--panel-menu-badge-background`, `--panel-menu-badge-foreground`.

## Design

Setup: plain surface (no card-in-dialog), title + count header,
progress bar, step rows with per-step icon chips, done state (check
chip), the first unfinished step carries the "Next" pill and the
only hint text, chevron affordance, footer with dismiss. Readable
density (Patrik 2026-12-27: the compact cut was unreadable): 36rem
wide, measured 19px title, 16px step labels, 14px hint at 1.5
line-height in `--setup-hint-foreground` (80% foreground mix, not
muted), short hints, generous row padding. Note the root rem
renders at 14px, so rem values land smaller than named — size vars
are set for the measured px. Label/hint size and hint colour are
theme vars (`--setup-label-size`, `--setup-hint-size`,
`--setup-hint-foreground`).

Panel menu: compact rows (density-chained height), icon + truncating
label, active row = accent surface + indicator bar + medium weight,
hover surface, count badge as a pill, open-but-inactive dot. Collapsed
rail keeps icon-only centring (existing index.css contract).

## Verification

Headless screenshot of the live client (welcome setup card + sidebar
panel menu) and the Setup dialog; unit tests for theme registry
coverage of the new vars; Biome on touched files; theme-var usage
index regenerated.
Setup: one flat list, no card (Patrik 2026-12-27: nested card in the
dialog, too much text together). The dialog adds only its surface and
padding (title is screen-reader-only; the checklist heading is the one
visible title). Header is title + "n of 5" and a thin progress line.
Steps are single-line rows (plain icon, short label, chevron); only
the next step carries a one-line hint and a semibold label. Server
detail paragraphs are not repeated in the dialog — attention items
the steps do not cover get one quiet line of labels. Readable type
kept from the readability fix: 18px title, 15px labels, 14px hint in
`--setup-hint-foreground`. Flat/spacious defaults live in the
`--setup-*` vars (transparent background/border, no shadow/padding,
30rem width), so a profile can still pin a card look as data.
