# UX phase 12 — Empty-workspace launchpad <!-- req:ux-phase12-0001 -->

Preserved contract detail (former plan: ux-phase12.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase12-0002 -->

Contract for the §1 P0 box in `.agents/requirements/ux.md`: "Empty <!-- req:ux-phase12-0003 -->
workspace becomes a launchpad: recent files, recent conversations,
pinned apps as cards, 'continue where you left off', new-file/new-chat/
new-document actions — accept: returning user sees their work, not a
void."

## Problem <!-- req:ux-phase12-0004 -->

The empty main area showed the first-run welcome (heading, three <!-- req:ux-phase12-0005 -->
buttons, setup checklist, shortcut watermark) to everyone, every time.
A returning user with recent files and conversations saw the same
placeholder as a first launch — their work was invisible until they
opened a panel and navigated back to it.

## Contract <!-- req:ux-phase12-0006 -->

- **One surface, two states.** `EmptyWorkspace` <!-- req:ux-phase12-0007 -->
  (`packages/client/src/components/EmptyWorkspace.tsx`, extracted from `App.tsx`)
  keeps the welcome + setup checklist for a user with nothing to
  resume, and becomes a launchpad the moment recent files or
  conversations exist: heading "Continue where you left off", the
  welcome pitch and checklist step aside.
- **Sections as cards**, each rendered only when it has entries: <!-- req:ux-phase12-0008 -->
  - *Recent files* — from the store's persisted `recentFiles` <!-- req:ux-phase12-0009 -->
    (most-recent-first, deduped, capped); a card shows file name +
    containing folder and opens the file in the editor
    (`openFileInEditor`, permanent).
  - *Recent conversations* — `chat.conversations.list` when signed <!-- req:ux-phase12-0010 -->
    in, seeded instantly from the chat localStorage mirror
    ("data everywhere"); sorted by `updatedAt` descending, capped.
    A card shows the title (kind-aware fallback) + last-activity
    date; clicking selects the conversation in the mirror and opens
    the Chat panel on it.
  - *Pinned apps* (launchpad state) — the account's `pinnedPanels` in pin order, <!-- req:ux-phase12-0011 -->
    filtered to real panel ids, icon + title cards opening the panel.
- **New actions stay**: Open Files, Start a chat, New document, <!-- req:ux-phase12-0012 -->
  Search… (with live palette binding), plus the shortcut watermark.
- **Pure section logic** in `packages/client/src/lib/launchpad/build-launchpad.ts` <!-- req:ux-phase12-0013 -->
  (one function per file): dedupe/cap/order/filter decisions are
  unit-tested; the component only renders and wires clicks.
- **Copy** is i18n (`launchpad.*`, EN/CS/SK), including the watermark <!-- req:ux-phase12-0014 -->
  labels that were hard-coded English.
- No profile special cases: cards use theme tokens <!-- req:ux-phase12-0015 -->
  (`--card`/`--border`/`--accent` via Tailwind semantic classes), so
  every profile restyles the launchpad as data. Pointer events pass
  through except on interactive elements, so tab drags still land on
  the grid; the column scrolls internally on short windows.
- What's-new entry names the surface. <!-- req:ux-phase12-0016 -->

## Verification <!-- req:ux-phase12-0017 -->

- Unit tests `.dev/tests/unit/launchpad.test.ts`: recent-file <!-- req:ux-phase12-0018 -->
  dedupe/cap/blank filtering, conversation ordering by recency with
  invalid dates last + cap, pinned filtering to valid ids in pin
  order, returning-user detection.
- Biome clean on touched files; bun build syntax check. <!-- req:ux-phase12-0019 -->
- Headless screenshot pending a quieter VM (same caveat as phases <!-- req:ux-phase12-0020 -->
  3–11); check after merge + hard-reload: close all tabs with recent
  files/conversations present → launchpad cards; fresh account →
  welcome + checklist unchanged.
