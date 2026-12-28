# CAD §1 Documents & Projects — slice 19 contract

Parity: `.agents/notes/parity/fusion360.md` §1 "Documents and projects" (27 boxes,
1 checked before this slice — §1 was skipped while §§3–20 landed; the
checklist's top-down rule makes it the next block).

## Model

No schema change. Document metadata lives inside the design document as
`documentMeta` (bounded zod in `cad-input.ts`, so panel saves keep it):

```ts
interface CadDocumentMeta {
  partNumber: string; description: string;
  project: string; folder: string; projectArchived: boolean;
  pinned: boolean; trashedAt?: string; hiddenFromRecent: boolean;
  readOnly: boolean; directModelling: boolean; templateId?: string;
  lastOpenedAt?: string;
  settings: { displayUnit: 'mm'|'cm'|'m'|'in'|'ft'; fractionalInches: boolean;
              precision: number; orientation: 'z-up'|'y-up';
              standard: 'iso'|'asme' };
  customProperties: Array<{ name: string;
    kind: 'text'|'number'|'date'|'yes-no'; value: string }>;
  autosave: { enabled: boolean; intervalMinutes: number };
}
```

Internal length unit stays mm (`units: 'mm'`); display unit is a
presentation conversion (`formatCadLength`, fractional-inch rendering).
Crash-recovery snapshots are hidden `cad_designs` rows named
`__recovery__:<designId>` (filtered from every library listing), written
by `cad.documents.recoverySave`, offered by `recoveryStatus`, applied by
`recoveryRestore`, dropped by `recoveryDiscard` / a clean save.

## Engine (`src/lib/cad/documents.ts`, pure)

- `normalizeCadDocumentMeta` — junk-tolerant repair/clamps.
- `CAD_TEMPLATES` + `cadDesignFromTemplate(id)` — parametric, direct
  modelling (timeline capture off), sheet-metal rule preset, drawing,
  manufacturing setup, electronics-linked, inch/ASME and metric/ISO
  presets (units, material, default parameters preset per template).
- `cadLibraryEntry` / `searchCadLibrary` — name/part-number/material/
  owner/modified search, project/folder/trash/archived filters, pinned
  first then recent; recent list with pin/remove/clear semantics.
- `cadDesignThumbnailSvg` — server-generated SVG from sketch/extrude
  geometry, derived from the saved document (refreshed on every save).
- `formatCadLength` / `parseCadLength` — unit conversion incl.
  fractional inches (1/64), precision.
- `validateCustomProperties`, `autosaveDue`, `recoveryOffer` decisions.

## Server (`src/server/cad-documents.ts`, auto-MCP)

`cad.documents.templates/createFromTemplate/library/updateMeta/
setPinned/trash/restore/purge/saveCopy/saveAs/projectOp/folderOp/
clearRecent/recoverySave/recoveryStatus/recoveryRestore/recoveryDiscard`.
All rows owner-scoped; read-only designs refuse meta edits except
unpin/trash; purge only from trash. Existing `cad.list` excludes
trashed + recovery rows so the panel open-first flow never opens them.

## Panel

`DocumentsSection` sidebar: template picker + create, search, pinned/
recent/project/folder/trash lists with open/pin/trash/restore/copy,
properties + custom properties editor, document settings (unit,
precision, orientation, standard), autosave toggle/interval (panel
save timer honours it), recovery offer banner. EN/CS/SK `cadDocs.*`.

## Honest partials

Share/collaboration, versioning/branching, import/export formats and
round-trip fidelity are the remaining §1 subsections (next slices).
Direct modelling is the capture-off flag + template; feature editing is
the same engine. Orientation/standard are document settings consumed by
drawings/threads defaults, not a viewport re-axis.
