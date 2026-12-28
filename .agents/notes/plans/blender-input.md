# Blender Keyboard, Mouse & Input — slice 38 (§20)

Compound boxes in `.agents/notes/parity/blender.md` §20 stay unchecked until
every clause is verified end-to-end (standing convention); §20 lines
are annotated with what this slice lands. No new dependencies: the
keymap model, chord algebra, expression evaluator and colour maths
are hand-written pure TypeScript, shared client/server, mutated
server-side. No profile special cases: input preferences are scene
data usable by every profile; Dockflow shell bindings stay in the
general keybinding registry and are only read here for conflicts.

## Model (`document.input`, optional, old scenes valid)

- Keymap preset: `blender` or `industryCompatible`. Each preset
  seeds a real binding catalogue covering §2–§19 (viewport
  navigation, object/mesh/sculpt/paint modes, animation, sequencer,
  scripting, workspaces, pies, search) — operator id, label,
  context (mode/editor scope), chord, enabled, built-in flag.
- Bindings: rebind, add, remove, toggle enabled, restore defaults;
  search by operator name, label or chord; import/export the whole
  keymap as validated JSON.
- Modal keymaps per operator (transform, knife, bevel, loop cut,
  sculpt stroke): confirm/cancel/axis-constraint/numeric-entry
  chords, editable through the same operator.
- Preferences: numpad emulation, emulate 3-button mouse (Alt+LMB),
  left/right click select, drag threshold, tweak events, continuous
  grab, tablet pressure/tilt, touch/trackpad gestures (two-finger
  orbit/pan/zoom, pinch, rotate, tap select), spacebar action
  (play/tools/search), pie menu on drag, shortcut OS display
  (auto/mac/windows).
- Colour field state: palette entries, gamma-aware display toggle,
  eyedropper sample slot.

## Engine (`src/lib/blender/input.ts`)

- `normalizeInput(document)` junk-tolerant, identity-stable: repairs
  unknown presets/contexts, malformed chords, duplicate binding ids,
  out-of-range preference numbers, non-hex palette colours; caps on
  every list.
- Chord algebra: parse/normalise (`shift+s` → `Shift+S`, modifier
  order Ctrl/Alt/Shift/Cmd), numpad emulation mapping
  (`1` → `Numpad1` when enabled), Alt+LMB → MMB event mapping,
  display formatting per OS (Cmd/Ctrl, ⌘/⌥/⇧ glyphs on mac).
- Resolution: given chord + context + panel-focus flag, resolve the
  winning binding (context-specific beats global; unfocused panel
  resolves nothing — scene-panel focus scoping).
- Conflict detection: duplicate chords inside a context, and chords
  colliding with the Dockflow shell binding catalogue (omnibar,
  save, close tab, …) reported with both owners.
- Numeric field expressions: safe recursive-descent evaluator
  (never `eval`) with `+ - * / % ^ ( )`, functions
  sqrt/abs/min/max/floor/ceil/round/sin/cos/tan, constants pi/e,
  length units mm/cm/m/km/in/ft converted to metres, angle units
  deg/rad, and the driver `#` prefix detected and reported.
- Drag scrub: value from pixel delta with shift precision (0.1×),
  ctrl step snapping, Backspace reset-to-default.
- Colour fields: RGB↔HSV↔HSL↔hex conversions, gamma encode/decode
  (sRGB), palette add/remove, eyedropper sample applied as colour.

## Procedures (auto-MCP)

`blender.input` (state + catalogue), `blender.inputEvaluate`
(resolution for a chord/context, conflicts, search results,
numeric-expression readout, colour readout, modal keymaps),
`blender.inputOperator` (preset, rebind/add/remove/toggle binding,
restore defaults, import/export keymap, modal chord edit,
preference update, palette, eyedropper, reset).

## Panel

Input sidebar section: preset picker, binding search + list with
rebind field and enable toggle, conflict readout, preference
toggles (numpad/3-button/select mouse/spacebar/pie-on-drag/tablet/
touch), numeric-expression tester, colour field (hex + HSV/HSL
readout + palette). EN/CS/SK strings under `blenderInput`. No
secondary panel header; the section sits in the existing sidebar
scroll like its siblings.

## Honest partials

OS-level global hotkey capture, real tablet tilt hardware events
and multi-touch gesture recognition on the canvas remain viewport
work; the keymap model, chord resolution/conflicts, modal keymaps,
input preferences, numeric expressions, drag-scrub maths and
colour-field maths are real over scene data.
