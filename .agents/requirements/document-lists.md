# Document requirements — §15 Lists & Multilevel

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§15 Lists & Multilevel). No profile special cases.

Engine `packages/client/src/lib/document/lists.ts` (pure, junk-tolerant):
- `ListLevelDef` ×9: format template (`%1.`), number style, bullet glyph/font/size/colour/picture, indent/hanging, follow tab/space/nothing, linked style, restart-after level, legal flag.
- `MultilevelDef` + gallery presets (legal, headings-linked, outline, bullets); `normalizeMultilevel`, `levelMarker(def, path)` incl. legal zero-pad.
- Numbering value: `applyNumberingValue` start-new/continue/set-value; restart/resume state.
- `promoteDemote(items, index, dir)` pure level shift clamped 0–8.
- List styles CRUD (`upsertListStyle`/`removeListStyle`, built-ins protected).
- Heading outline numbering (`outlineNumber(headings)` chapter paths).
- `abstractNumXml`/`parseAbstractNumXml` OOXML round-trip with overrides.

Server `document.lists.*` (auto-MCP): catalogue, marker, numberingValue, promoteDemote, styleOp, outline, abstractNum, parseAbstractNum.
Panel: Lists bar in WysiwygEditor toolbars — gallery apply, legal toggle, set numbering value, promote/demote, restart/resume; EN/CS/SK.
Parity §15 boxes flip only where engine+UI+round-trip verified; picture bullet stored as data-URL id, rendering via bulletSymbol fallback annotated if partial.
