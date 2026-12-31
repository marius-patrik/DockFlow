# Sheet requirements — workbook file / Backstage core <!-- req:sheet-workbook-file-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-workbook-file-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(File / Backstage). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope (top-down File / Backstage) <!-- req:sheet-workbook-file-0003 -->

- Workbook properties: title, author, last modified by, tags (keywords), <!-- req:sheet-workbook-file-0004 -->
  category, comments, subject, company, manager, status, language —
  stored on the workbook model, round-tripped through xlsx core/app
  properties via ExcelJS.
- Custom document properties: named text / number / date / yes-no values <!-- req:sheet-workbook-file-0005 -->
  on the model, validated server-side, preserved in saved workbooks.
  (ExcelJS has no custom-properties writer; xlsx export keeps them out
  rather than writing a non-standard part — noted in parity.)
- Mark as Final: `final` flag on the model; server rejects `update` <!-- req:sheet-workbook-file-0006 -->
  mutations against a final workbook (read-only final status) until the
  flag is cleared through `sheet.setFinal { final: false }`; panel shows
  the final state and blocks save.
- Inspect Document: server report (personal-info fields present, hidden <!-- req:sheet-workbook-file-0007 -->
  sheets/rows/columns, hidden defined names, comments/metadata surface,
  external-reference formulae) plus `removePersonalInfo` transform that
  strips author/last-modified-by/company/manager/custom properties.
- Check Accessibility: server report (default sheet names, merged-cell <!-- req:sheet-workbook-file-0008 -->
  ranges, blank sheets, very small text styles where recorded, images
  without alt text when present in the model) with severity + location.
- Check Compatibility: server report for older-Excel gaps (post-2007 <!-- req:sheet-workbook-file-0009 -->
  functions such as XLOOKUP/IFS/TEXTJOIN/SWITCH/MAXIFS, >65,536 rows or
  >256 columns in use, sheet names >31 chars, defined-name count,
  conditional-format / validation features) with severity + location.
- Save As: `sheet.saveAs` creates a new saved workbook under a new name <!-- req:sheet-workbook-file-0010 -->
  from an id or ad-hoc snapshot (the original is untouched); format
  export stays `exportXlsx` / `exportDelimited`.

## Contract <!-- req:sheet-workbook-file-0011 -->

Model (`packages/client/src/lib/sheet-model.ts`, all optional with defaults so existing <!-- req:sheet-workbook-file-0012 -->
snapshots parse unchanged):

<!-- req:sheet-workbook-file-0013 -->

```ts
properties: {
  title?, author?, lastModifiedBy?, tags?, category?, comments?,
  subject?, company?, manager?, status?, language?
}
customProperties: [{ name, type: 'text'|'number'|'date'|'boolean', value }]
final: boolean (default false)
```

Pure engine `packages/client/src/lib/sheet-workbook-file.ts` (one concern, unit-tested): <!-- req:sheet-workbook-file-0014 -->
`inspectWorkbook`, `removePersonalInfo`, `checkAccessibility`,
`checkCompatibility`, `validateCustomProperties`. Server procedures in
`packages/server/src/sheet.ts` (auto-MCP): `sheet.inspect`, `sheet.accessibility`,
`sheet.compatibility`, `sheet.removePersonalInfo`, `sheet.setFinal`,
`sheet.saveAs`. Panel: `packages/client/src/components/sheet/sheet-file-section.tsx`
sidebar section (properties editor, custom properties, final toggle,
inspect/accessibility/compatibility reports, Save As name field).
i18n EN/CS/SK under `sheet.file.*`.

No new dependencies. No schema change (workbook jsonb). No profile <!-- req:sheet-workbook-file-0015 -->
special cases.
