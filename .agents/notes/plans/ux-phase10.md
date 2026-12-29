# UX phase 10 — contextual help on complex surfaces

Contract for the §16 P0 box in `.agents/notes/requirements/ux.md`: "Contextual
help: `?` affordance on complex surfaces (keychain, database, diagram,
profiles) opening anchored explanations."

## Problem

The Help centre (phase 4) explains the shell, but the surfaces with the
most concepts of their own — the keychain vault, the database panel,
the diagram editor, and profiles in Settings — have no in-place
explanation. A first-time user must leave the surface and guess where
the answer lives.

## Contract

- **Topic registry, data only** (`packages/client/src/lib/help/contextual-help.ts`):
  one topic per complex surface, keyed by the panel id that owns it —
  `keychain`, `data` (Database), `flow` (Diagram), `settings`
  (profiles). A topic is `{ panelId, pointCount }`; all copy lives in
  i18n under `help.context.<panelId>.{title,summary,point1..pointN}`
  (EN/CS/SK). Adding a surface is one registry row plus its strings —
  no component changes.
- **Pure resolution**: `contextualHelpTopic(panelId)` returns the
  topic for an exact panel id, else `null`. Per-instance ids
  (`editor:<path>`, `browser:<id>`, `document:<path>`) and panels
  without a topic resolve to `null`, so the affordance only appears
  where an explanation exists.
- **`?` affordance in the toolbar, never a panel header**: the global
  toolbar and the per-panel toolbar fallback append a `?` action
  (`help.contextual`, CircleHelp icon, custom tooltip, accessible
  name) when the active/owning panel has a topic. It flows through
  the same overflow measuring as every other toolbar action, so
  spacing and profile chrome stay consistent; no profile gets a
  special case.
- **Anchored explanation**: the button opens the existing Help
  centre at a new `context` section showing that surface's topic —
  title, one-line summary, three concrete points, and an
  "Open <surface>" action that closes help and opens the panel.
  Switching sections inside the dialog keeps the topic; opening help
  from elsewhere defaults the topic to the active panel.
- **Same entry points as every help surface**: a rebindable
  `help.contextual` command ("Help for this panel", palette-reachable,
  cheat-sheet listed) resolves the topic from the active panel, and
  the menubar Help menu carries the same item, disabled with an
  honest label when the active panel has no topic. The
  `dockflow:help` event detail accepts `'context'` or
  `{ section: 'context', panelId }`.
- **i18n**: section label, button/menu/command copy and all four
  topics in EN/CS/SK.

## Verification

- Unit tests `.dev/tests/unit/contextual-help.test.ts`: the four complex
  surfaces resolve, per-instance and topic-less panels resolve to
  `null`, topic ids are unique with a positive point count.
- Biome clean on touched files; bun build syntax check for the
  toolbar, dialog, App and menubar modules.
