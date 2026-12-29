# UX §18 Forms & input craft — close-out (TODO row 21)

Contract for flipping the four open §18 boxes in
`.agents/notes/requirements/ux.md`. Everything configurable through the
existing systems (settings, theme vars, i18n EN/CS/SK); no profile or
person special cases.

## 1. Labels / required / inline+summary errors / focus first error (P0)

The shared engine (`packages/client/src/lib/form-errors/`, `FormErrorSummary`,
`RequiredMark`) is adopted in 100+ files. Remaining silent-disabled
form submits found by audit adopt it in this change:

- GitHub gist create + edit: visible labels (description marked
  optional, filename/content required), submit disabled only while
  pending, failed submit shows summary + inline errors and focuses
  the first invalid field; duplicate filenames explained.
- GitHub account block-user: visible label + required mark, invalid
  username explained inline + summary instead of a disabled button.
- Blender material preset Add and CAD sketch explode-text: enabled
  buttons, missing choice/text explained inline at the field.

## 2. Smart defaults, format-on-blur with undo, unit-aware numerics (P1)

Already shipped: `packages/client/src/lib/smart-defaults/` (file/folder/branch/table),
shared `NumericInput` (draft-until-commit, locale format on commit,
Esc undo, typed-unit conversion) adopted everywhere — measured
0 raw `type="number"` inputs in `packages/client/src/`. This change adds the gist
filename smart default (majority extension of sibling draft files,
uniquified, selected on focus) and a positive audit test pinning
zero raw number fields plus the suggestion behaviour.

## 3. Multi-step progress / back without loss / summary (P1)

Shared `packages/client/src/lib/multi-step-flow/` + `MultiStepProgress`/
`MultiStepSummary` (two-factor flow adopted). This change adopts it
in the Document mail-merge wizard: named steps with Step n of m,
Back/Next that keep every field's state, and a summary (merge type,
included recipients, validation issues) before Finish & merge.

## 4. Inline AI assist in long text fields, opt-in, diff accept/reject (P2)

- Setting `agent.inlineAssist` (boolean, default off — opt-in),
  registered like every other setting (schema, defaults, synonyms,
  workspace keys, surface partition).
- Server: `agent.inlineAssist` tRPC mutation — same LiteLLM gateway
  and model resolution as chat (`agent.defaultModel` from the client,
  else `LITELLM_DEFAULT_MODEL`), no tools, fail-closed JSON errors
  (`no-model`, `gateway-unreachable`) the UI explains.
- Pure lib `packages/client/src/lib/inline-ai-assist/`: prompt builder per action
  (improve / shorten / expand) and a word-level diff producing
  same/added/removed segments.
- Component `InlineAiAssist`: renders only when the setting is on;
  action buttons, busy state, diff view with Accept (replaces the
  field value) / Reject (keeps it), error explained inline.
- Adopted in the Source Control commit-message field (long text).
  The component is field-agnostic: any long text field adopts it by
  passing value + onAccept.

## Evidence

Positive unit tests (word diff, prompt, gist smart default, form
adoption pins, mailings steps, zero raw number fields), EN/CS/SK
copy for every new string, screenshot specimen of the four surfaces,
`bun run preflight` clean before push.
