# KiCad project home, recent, tree, title block, templates gallery (slice 41)

Contract for parity §1 remainder (425 checked / 106 open on slice 40,
which built §5 board navigation): project-home UI over the slice 6/7/8
engines — recent projects, project tree, per-sheet/board title block,
built-in templates gallery with previews, user templates directory
scanning. No new dependencies, no profile special cases; engine pure,
panel renders, procedures auto-MCP. Stacked on slice 40 tip
(`agent/pcb-parity-slice40`, unmerged) so slices 37–41 land whole.

## Engine (`src/lib/kicad/project-home.ts`, pure)

- **Recent projects** — junk-tolerant `normalizeRecentProjects`
  (dedupe by path keeping newest/pinned, name derived from path when
  blank, pinned-first then newest, cap 20, missing recomputed from an
  existing-paths set when supplied), diacritics-folded
  `searchRecentProjects`, `recentProjectSummary` (total/pinned/missing).
  Pin/remove/clear/add stay in `project-templates.ts` (slice 7).
- **Project tree** — `projectTreeGroups(paths)`: classified files
  (slice 6 `projectTree`) grouped sheets / board / libraries /
  outputs / project / other with counts, folder prefix preserved;
  `projectHomeSummary` counts per kind + hasSchematic/hasBoard.
- **Templates gallery** — `templateGallery({query, category,
  userTemplates})`: built-ins + scanned user templates as preview
  cards `{template, source, areaMm2, aspectRatio, preview}` where
  preview is a normalised 100×100 outline rect + corner mounting
  holes scaled from the real board outline; diacritics-folded search
  over name/category/description; categories list with counts.
- **User templates directory** — `scanUserTemplates(files)`:
  every `<dir>/template.json` in a file listing becomes a template
  (slice 7 `parseUserTemplate`), with `hasIcon` (`icon.svg`) /
  `hasInfo` (`meta/info.html`) / file count per directory; malformed
  manifests reported as per-directory errors, never thrown; duplicate
  ids keep the first and report the rest.
- **Title block / page settings** — `normalizeTitleBlockFields`
  (trim, cap comments at 9), `applyTitleBlockToSchematic` (pageSetup
  + paper mirror), `applyTitleBlockToBoard` (new optional
  `Board.pageSetup`; `.kicad_pcb` parse reads `(paper …)` +
  `(title_block …)`, serialize writes them instead of hardcoded A4 —
  empty title block still serializes paper only, byte-compatible for
  default boards), `titleBlockDiff` (changed fields for the panel).

## Server (auto-MCP `kicad.projectHome.*`)

`recent`, `tree`, `gallery`, `scanUserTemplates`, `titleBlock`
(bounded zod inputs; titleBlock takes schematic/board page setups +
edit and returns both updated setups + diff).

## Panel

Project sub-editor gains a **Project home** section above the wizard:
recent list (persisted per account in localStorage, seeded with the
current project; pin/remove/clear/search, missing badge, open =
loads the entry name into the wizard), grouped project tree of the
current project files, templates gallery preview cards (SVG outline
preview, category filter + search, click selects the wizard
template; user-template directory upload scans `template.json`
bundles into the gallery), title-block editor (paper, portrait,
title/date/rev/company/comments) applied to both the live schematic
and board documents. EN/CS/SK `kicadProjectHome.*`.

## Parity flips

§1: recent projects list; project tree view; title block / page
settings per sheet and board; built-in templates gallery with
previews; user templates directory support. Partial annotated:
open project from file tree/omnibar/recent (recent-list open live in
panel; file-tree/omnibar routing remains).
