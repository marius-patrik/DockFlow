# Sheet slice 4 — Names / conditional formatting / validation panel UI

Status: implemented (slice 4). Parity: .agents/notes/parity/sheet.md Defined Names,
Conditional Formatting, Data Validation sections.

## Contract

Slice 3 landed the model (`definedNames`, per-sheet `conditionalFormats` /
`dataValidations` in `src/lib/sheet-model.ts`), server evaluation
(`sheet.evaluateRules`, auto-MCP) and xlsx round-trip, with panel UI pending.
Slice 4 adds the panel UI only; no schema, procedure or dependency changes.

- Pure edit helpers in `src/lib/sheet-rule-edits.ts` (one responsibility:
  immutable workbook edits for names/rules) + A1 range parse/format in
  `src/lib/sheet-a1-range.ts`. Both unit-tested.
- `src/components/sheet/sheet-rules-section.tsx` renders in the Sheet panel
  sidebar: Name Manager (list/filter scope/delete, Define Name form with
  scope + comment, create names from selection top row), Conditional
  Formatting (rule list with priority/stop-if-true, New Rule form for
  cellIs/containsText/duplicate/unique/top10/aboveAverage/expression,
  clear rules for sheet), Data Validation (rule list, form for all criteria
  types + operator + formulae/list source + ignore blank + prompt + error
  alert style, circle-invalid via server `evaluateRules` readout).
- Edits apply to a snapshot of the live workbook and reload it into Univer,
  marking the workbook dirty; Save persists through the existing path.
  Calculation/evaluation stays server-side.
- Strings EN/CS/SK under `sheet.rules.*`.
