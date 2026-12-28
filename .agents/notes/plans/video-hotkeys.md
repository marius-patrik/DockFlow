# Video Hotkeys — Contract (parity §27, slice 24)

Status: implemented (slice 24; parity 254/474).

## Goal

Every VLC default hotkey in `.agents/notes/parity/video.md` §27 is a real,
rebindable Dockflow command scoped to the Video panel, replacing the
hard-coded keydown handler in `use-video-playback.ts`. One catalogue is
the source of truth for the panel, the sidebar reference, the server
catalogue/conflict procedures (auto-MCP) and the unit tests.

## Catalogue (`src/lib/video-hotkeys.ts`, pure)

```ts
interface VideoHotkey {
  /** Stable command id, `video.*`, registered in the keybinding registry. */
  commandId: string;
  /** Action key the panel dispatcher switches on. */
  action: VideoHotkeyAction;
  label: string;
  /** Dockflow binding format (`space`, `shift+arrowleft`, `mod+t`, …). */
  defaultBinding: string;
  group: 'transport' | 'seek' | 'audio' | 'rate' | 'display' | 'tracks' | 'misc';
}
```

- Defaults are VLC's: Space/S/F/Esc, arrows (short/long/medium jumps,
  volume), M, Ctrl+arrows rate fine, +/-/= rate, [ ] fine rate,
  N/P, L loop, R random, A aspect, C crop, O fit/original, Z zoom,
  V subtitle cycle, B audio cycle, G/H subtitle delay, J/K audio
  delay, D deinterlace, T time display, E frame step, Ctrl+T
  go-to-time, Ctrl+B bookmark here, Ctrl+L A–B loop, Shift+S
  snapshot, Shift+R record toggle, 0–9 percent seek.
- `+` is bound as `shift+=` (the physical key event the registry
  produces for the `+` key on standard layouts); the catalogue label
  states `+`. Numpad crop/zoom variants are status-only (browser key
  events do not distinguish numpad keys reliably) and stated in the
  sidebar + catalogue `status` field.
- Every command registers with `whenClause: "activePanelId == 'video'"`
  so keys only fire while the Video panel is active, never while
  typing (registry typing guard), and rebind through the existing
  Settings → Keybindings editor / `keybindings.overrides` /
  keybindings.json layers. No new persistence.
- Existing §25 control commands keep their ids
  (`video.playPause`, `video.next`, …); their defaults become the VLC
  keys. The previous `mod+alt+v/. ,` defaults are superseded — user
  overrides still win.

## Pure helpers

- `hotkeyConflicts(overrides, shellBindings)` — duplicate effective
  bindings inside the catalogue, plus collisions with supplied shell
  bindings (command id + binding + optional when-clause). A shell
  binding gated to a different panel is reported as `scoped`, not a
  hard conflict; ungated or same-panel collisions are `conflict`.
- `percentSeekTarget(digit, durationSec)` — 0–9 → 0–90 % target,
  null for unknown duration / junk digit.
- `cycleIndex(current, count)` — next track index including the
  "off" position (-1) for subtitle/audio cycling.
- `nextZoom(zoom)` — VLC zoom cycle ladder.
- `searchHotkeys(query)` — diacritics-folded catalogue search.

## Panel wiring

- `VideoPanel` registers every catalogue command via `useKeyCommand`
  (fixed catalogue, stable hook order) dispatching to existing
  transport/display/track actions; OSD readout for cycles/delays.
- Record toggle (Shift+R) and go-to-time (Ctrl+T) and bookmark
  (Ctrl+B) dispatch through sidebar section events the same way the
  toolbar does where a section owns the state; where no section is
  mounted the action is stated via OSD/toast, never a silent no-op.
- The hard-coded `useEffect` keydown handler in
  `use-video-playback.ts` is deleted; media-session handlers stay.
- Sidebar `VideoHotkeysSection`: searchable reference list with
  effective bindings (live from the registry), conflict readout
  against shell bindings, numpad/global status lines. EN/CS/SK.

## Server (auto-MCP)

`src/server/video-hotkeys.ts`: `video.hotkeyCatalogue` (catalogue +
status), `video.hotkeyConflicts` (overrides + shell bindings in,
conflict report out). No media access, protected procedure.

## Verification

Unit tests (`tests/unit/video-hotkeys.test.ts`): catalogue covers
every §27 line, unique command ids, VLC defaults exact, conflict
matrix (duplicate/scoped/ungated/override-resolves), percent seek,
cycle/zoom helpers, search. `scripts/video-smoke.ts` gains procedure
presence checks. Biome + bun-build on touched files.
