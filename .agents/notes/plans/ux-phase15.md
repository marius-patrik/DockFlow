# UX phase 15 — progressive disclosure for advanced surfaces

Contract for the §1 P1 box in `.agents/notes/requirements/ux.md`: "Progressive
disclosure: advanced surfaces (shell-layout edit, theme stack editor,
context-menu editor) introduce themselves on first open with a one-line
purpose + link to help."

## Problem

The three deepest customisation surfaces open cold: a wall of controls
with no statement of what the surface is for, what is safe to touch, or
where to learn more. First-time users either avoid them or change
things without knowing the change is live and reversible.

## Contract

- **One shared component**: `SurfaceIntro` renders a one-line purpose,
  a safety note (changes apply live / are reversible), a "Learn more"
  link that opens the Help centre tour via the existing
  `dockflow:help` event, and a dismiss ("Got it") button. Semantic
  theme tokens only, so every profile restyles it as data; no profile
  special cases, no secondary panel header.
- **Three surfaces, data-driven copy**: `shell-layout` (edit panel in
  `ShellLayout`), `theme-stack` (`ProfileStackEditor`), and
  `context-menu` (`ContextMenuEditor`). Copy is i18n
  `surfaceIntro.<id>.{title,purpose,safety}` plus shared
  `surfaceIntro.{learnMore,gotIt}` in EN/CS/SK (parity-enforced).
- **First open only, dismiss forever**: seen state persists in
  localStorage (`dockflow-surface-intros-v1`, a JSON array of surface
  ids). Pure logic in `packages/client/src/lib/surface-intro/` (one function per
  file): `parseSeenSurfaceIntros` tolerates junk/unknown ids,
  `markSurfaceIntroSeen` returns a new deduped list. Dismissing one
  surface never hides another; a dismissed intro never reappears.
- **Accessible**: `role="note"` with an `aria-label`, real buttons,
  focus-visible rings, dismissal is a labelled action (never
  colour/icon alone). Reduced motion: no animation is introduced.
- What's-new entry names the surfaces. No new dependencies.

## Verification

- Unit tests `.dev/tests/unit/surface-intro.test.ts`: junk-tolerant parse,
  unknown-id drop, dedupe, mark-seen immutability.
- i18n parity test stays green with the new keys in all locales.
- Biome clean on touched files; bun build syntax check.
- Headless screenshot pending (same caveat as phases 3–14); the §1
  box is flipped with that caveat noted.
