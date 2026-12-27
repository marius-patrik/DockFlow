# Styling: form control padding/gap vars (§C)

Contract for the STYLING-ENGINE §C box "Form control padding/gap vars".

## Problem

`--input-height`/`--input-padding-x` exist and are consumed by the
`[data-slot="input"]` rule, but the rest of the form surface is
hard-coded Tailwind spacing in the shared primitives: input `py-1`,
textarea `px-2.5 py-2`, select trigger `py-2 pr-2 pl-2.5`, and the
Field composition gaps (`gap-2` label↔control, `gap-5` group,
`gap-4` set / nested group, `gap-0.5` content). A profile cannot
tighten or loosen forms without component branches.

## Vars (Controls group, registry + `index.css` defaults)

Defaults reproduce stock exactly:

- `--input-padding-y: 0.25rem`
- `--textarea-padding-x: var(--input-padding-x)` (chains)
- `--textarea-padding-y: 0.5rem`
- `--select-padding-x: var(--input-padding-x)` (chains; inline-start,
  inline-end keeps the stock 0.125rem chevron inset via calc)
- `--select-padding-y: 0.5rem`
- `--form-field-gap: 0.5rem` (label ↔ control)
- `--form-group-gap: 1.25rem` (fields in a group)
- `--form-set-gap: 1rem` (fieldset / nested group; checkbox/radio
  sets keep the stock 0.75 ratio via calc)
- `--form-content-gap: 0.125rem` (label/description stack)

## Consumption

Unlayered `[data-slot=…]` rules beside the existing input/button
rules (same mechanism, wins over utilities): input padding-block,
textarea padding, select-trigger padding, field/field-group/
field-set/field-content gap. Nested field-group keeps the tighter
set gap. No component edits; caller padding classes on these
primitives are overridden exactly as `--input-height` already does.

## Profile data

VS Code ships tighter form geometry as colour-layer data in both
modes (`--input-padding-x: 0.375rem`, `--input-padding-y: 0.125rem`,
`--form-field-gap: 0.375rem`, `--form-group-gap: 0.75rem`); chained
textarea/select padding follows automatically. Any profile can do
the same — no profile branches.

## Verification

Unit tests pin registry defaults, CSS defaults, consumption rules,
chaining, and VS Code data in both modes; theme-stack suite green;
theme-drift unchanged apart from pre-existing FAILs.
