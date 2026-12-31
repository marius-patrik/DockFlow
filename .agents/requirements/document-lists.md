# Document requirements — §15 Lists & Multilevel <!-- req:document-lists-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-lists-0002 -->
parity state and open clauses live in [document.md](document.md)
(§15 Lists & Multilevel). No profile special cases.

Engine `packages/client/src/lib/document/lists.ts` (pure, junk-tolerant): <!-- req:document-lists-0003 -->
- `ListLevelDef` ×9: format template (`%1.`), number style, bullet glyph/font/size/colour/picture, indent/hanging, follow tab/space/nothing, linked style, restart-after level, legal flag. <!-- req:document-lists-0004 -->
- `MultilevelDef` + gallery presets (legal, headings-linked, outline, bullets); `normalizeMultilevel`, `levelMarker(def, path)` incl. legal zero-pad. <!-- req:document-lists-0005 -->
- Numbering value: `applyNumberingValue` start-new/continue/set-value; restart/resume state. <!-- req:document-lists-0006 -->
- `promoteDemote(items, index, dir)` pure level shift clamped 0–8. <!-- req:document-lists-0007 -->
- List styles CRUD (`upsertListStyle`/`removeListStyle`, built-ins protected). <!-- req:document-lists-0008 -->
- Heading outline numbering (`outlineNumber(headings)` chapter paths). <!-- req:document-lists-0009 -->
- `abstractNumXml`/`parseAbstractNumXml` OOXML round-trip with overrides. <!-- req:document-lists-0010 -->

Server `document.lists.*` (auto-MCP): catalogue, marker, numberingValue, promoteDemote, styleOp, outline, abstractNum, parseAbstractNum. <!-- req:document-lists-0011 -->
Panel: Lists bar in WysiwygEditor toolbars — gallery apply, legal toggle, set numbering value, promote/demote, restart/resume; EN/CS/SK.
Parity §15 boxes flip only where engine+UI+round-trip verified; picture bullet stored as data-URL id, rendering via bulletSymbol fallback annotated if partial.
