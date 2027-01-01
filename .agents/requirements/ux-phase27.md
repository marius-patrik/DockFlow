# UX phase 27 — chat drafts survive reload, panel close and switching <!-- req:ux-phase27-0001 -->

Preserved contract detail (former plan: ux-phase27.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase27-0002 -->

Contract for §12 P0 "Crash/reload recovery: unsaved buffers, terminal <!-- req:ux-phase27-0003 -->
scrollback, chat drafts, form inputs restored with a 'recovered'
notice" and §20 Chat P0 "draft persistence per conversation" in
`.agents/requirements/ux.md`. Phases 23–26 covered notifications; this
phase closes the chat-draft part of data-loss prevention.

## Problem <!-- req:ux-phase27-0004 -->

All three composers (Agent, ACP agent, assistant bridge) keep the draft in <!-- req:ux-phase27-0005 -->
component state keyed by conversation (`key={selected.id}` in
ChatPanel). Switching conversation, closing the panel, reloading or
crashing discards whatever was typed. The offline banner even
promises "drafts … are saved on this device" — today they are not.

## Contract <!-- req:ux-phase27-0006 -->

- **Pure engine** `packages/client/src/lib/chat-drafts/` (one function per file): <!-- req:ux-phase27-0007 -->
  a draft map `Record<draftId, { text, updatedAt }>` with
  junk-tolerant parsing (non-objects, non-string text and bad
  timestamps dropped; text capped at 20,000 chars; map capped at
  the 100 most recent drafts) and an upsert that removes the entry
  when the text is empty or whitespace-only.
- **Account-scoped storage**: one localStorage key via <!-- req:ux-phase27-0008 -->
  `accountMirrorKey('dockflow-chat-drafts-v1')`, so an account
  switch never surfaces the previous account's drafts (§12 session
  safety). Reads/writes fail silent (quota, private mode) — a draft
  is a convenience, never a crash. Draft ids are kind-prefixed
  (`chat:<id>`, `acp:<id>`, `assistant:<id>`).
- **Hook** `useChatDraft(draftId)` returns `[draft, setDraft, <!-- req:ux-phase27-0009 -->
  restored]`: initial state loads the saved draft synchronously
  (no flash of empty composer); writes debounce 300 ms with a flush
  on unmount, so switching conversation mid-sentence keeps the
  text; clearing (send, cancel edit) writes through immediately so
  a sent message can never resurrect as a draft.
- **Recovered notice**: when a non-empty draft is restored, the <!-- req:ux-phase27-0010 -->
  composer area shows one subtle localised line ("Draft restored")
  until the user edits or sends — restored work is visible, not
  magic. EN/CS/SK copy.
- Editing a sent message loads its text into the composer as today; <!-- req:ux-phase27-0011 -->
  if the tab dies mid-edit the text returns as a normal draft
  (sending appends instead of replacing) — text is never lost.
- Attachments and context chips are not persisted (binary/session <!-- req:ux-phase27-0012 -->
  state); the text is. No new settings, dependencies or profile
  special cases; defaults reproduce stock behaviour plus recovery.

## Verification <!-- req:ux-phase27-0013 -->

Unit tests (`.dev/tests/unit/chat-drafts.test.ts`): parse junk/caps, <!-- req:ux-phase27-0014 -->
upsert add/update/remove-on-empty, cap eviction keeps newest,
storage round-trip with an injected fake, account key scoping,
clear-on-send does not resurrect.
