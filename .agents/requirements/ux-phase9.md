# UX phase 9 — dangerous settings confirm on enable <!-- req:ux-phase9-0001 -->

Preserved contract detail (former plan: ux-phase9.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase9-0002 -->

Contract for the §15 P0 box in `.agents/requirements/ux.md`: "Dangerous <!-- req:ux-phase9-0003 -->
settings (read-only SQL off, show internal tables, clipboard persist)
carry consequence copy + confirm on enable."

## Problem <!-- req:ux-phase9-0004 -->

Risky settings flip instantly in the Settings panel. Turning on <!-- req:ux-phase9-0005 -->
`database.showInternalTables` or `browser.allowLocalNetwork`, turning
off the destructive/unsaved confirmations, or setting the keychain
auto-lock / clipboard-clear delays to "never" takes effect with no
consequence copy and no chance to back out. The description line is
the only warning, and it reads the same whether the value is safe or
dangerous.

## Contract <!-- req:ux-phase9-0006 -->

- **Schema-driven, no per-field code.** A field in `settings.json` <!-- req:ux-phase9-0007 -->
  may carry `danger: { when, consequence }`:
  - `when` — the exact value that is dangerous (boolean `true`/`false` <!-- req:ux-phase9-0008 -->
    or number `0`). Entering that value from any other value requires
    confirmation; leaving it never does.
  - `consequence` — one plain-language sentence naming what becomes <!-- req:ux-phase9-0009 -->
    possible / stops being protected, shown in the dialog. Positive,
    specific, no fear copy (§21).
- **Pure decision logic** `packages/client/src/lib/dangerous-setting/` (one function <!-- req:ux-phase9-0010 -->
  per file): `dangerousSettingChange(field, previous, next)` returns
  the danger descriptor when the change enters the dangerous value,
  else `null`. No change (previous === next) never prompts, so
  re-rendering or re-applying a stored dangerous value is silent —
  only the act of choosing it asks.
- **Settings panel wiring:** `updateValue` consults the decision <!-- req:ux-phase9-0011 -->
  logic before applying. A dangerous change is held as pending state
  and an `AlertDialog` names the setting (title is the question:
  "Turn on X?" / "Set X to never?"), shows the consequence, and
  offers Cancel (default focus, value unchanged) and a destructive-
  styled confirm. Confirming applies through the same `updateValue`
  path (autosave, validation, persistence unchanged). Every other
  write path (JSON tab, profile layers, MCP) is data, not a user
  gesture, and stays unprompted — the guard is on the human action.
- **Fields covered:** `database.showInternalTables` (true), <!-- req:ux-phase9-0012 -->
  `browser.allowLocalNetwork` (true), `clipboard.persist` (true),
  `general.confirmDestructive` (false),
  `general.confirmCloseDirty` (false),
  `keychain.autoLockMinutes` (0), `keychain.clipboardClearSeconds`
  (0). New dangerous fields opt in by adding the schema block.
- **i18n:** dialog chrome strings EN/CS/SK; consequence copy lives in <!-- req:ux-phase9-0013 -->
  the schema beside the label/description it belongs to.

## Verification <!-- req:ux-phase9-0014 -->

- Unit tests `.dev/tests/unit/dangerous-setting.test.ts`: entering the <!-- req:ux-phase9-0015 -->
  dangerous value prompts (boolean on, boolean off, number zero),
  leaving it does not, no-op does not, fields without `danger` never
  prompt.
- Biome clean on touched files; settings schema still parses <!-- req:ux-phase9-0016 -->
  (theme-stack smoke).
