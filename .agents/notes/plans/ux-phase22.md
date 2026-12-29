# UX phase 22 — feature discovery rotation in the empty state

Contract for the §2 P2 box in `.agents/notes/requirements/ux.md`: "Feature
discovery rotation: subtle 'did you know' in empty states, capped
frequency, never modal." It stacks on `agent/ux-phase21` (merging it
lands phases 19–22). Phases 1–21 covered launchpad, palette/states,
cheat-sheet/offline/toast, help centre, motion, keybinding conflicts,
auth form, window title, dangerous settings, contextual help, UI zoom,
launchpad cards, i18n parity, onboarding profile picker, progressive
disclosure, settings synonyms, coach marks, what's-new deep links,
localised time/numbers, and help search.

## Problem

Dockflow's depth (profiles with per-profile settings, SSH hosts,
customisable context menus, shell-layout editing, UI zoom, clipboard
history, help search) is invisible from the surface a returning user
sees most when nothing is open: the launchpad. Help and the tour exist
but must be sought out. A single rotating, dismissible tip in that
empty state surfaces one capability at a time without interrupting
work.

## Contract

- **Pure engine** `packages/client/src/lib/feature-tips/` (one function per file):
  - `FEATURE_TIPS` registry: stable id + destination (a panel id, the
    command palette, or a command id). Copy lives in i18n as
    `featureTip.<id>` so every locale carries the same rotation.
  - State `{ dismissed: string[], lastShownDay: string | null,
    lastShownId: string | null, optedOut: boolean }`, persisted in
    localStorage (`dockflow-feature-tips-v1`), junk-tolerant parse.
  - `pickFeatureTip(state, today)` — capped frequency: at most one
    tip per calendar day, and the same tip all day (stable, never
    reshuffles on re-render). The next day advances to the next
    undismissed tip in registry order, wrapping. Dismissed tips never
    return; when every tip is dismissed, or the user opts out, the
    result is `null` forever.
  - `dismissFeatureTip` / `optOutFeatureTips` return new state.
- **Surface**: one subtle line in the returning-user launchpad
  (`EmptyWorkspace`), below the quick actions and above the recent
  cards: "Did you know?" + tip + Try it (opens the destination) +
  Dismiss + Don't show tips. Never modal, no animation, semantic
  theme tokens only — every profile restyles it as data. The
  first-run welcome keeps its picker + checklist without a tip, so
  onboarding is not competing with discovery.
- **Copy**: EN/CS/SK for heading, actions and all eight tips; i18n
  parity test covers the new keys. No new dependencies, no profile
  special cases, no server procedure (local only, works signed out).

## Verification

Unit tests (`.dev/tests/unit/feature-tips.test.ts`): first pick is the
first tip, same-day stability, next-day advance + wrap, dismissed
tips skipped and never return, all-dismissed and opt-out yield null,
junk state parses to defaults, every registry id has EN/CS/SK copy
(via the parity suite) and a destination. Biome clean on touched
files; component bun-build syntax ok. Headless screenshot under
parallel load is the standing caveat; check after merge + hard-reload:
close all tabs as a returning user → one tip line under the actions,
Try it opens the surface, Dismiss hides it that day and it never
returns, Don't show tips removes the line permanently.
