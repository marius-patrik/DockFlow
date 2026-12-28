# Slide slice 22 contract — Layouts, Masters & Themes (§12)

Off `origin/dev` (slice 21 §11 View landed, parity 244 checked / 352 open).
No new dependencies, no profile special cases. Old decks parse unchanged
(all fields defaulted). Form follows function.

## Model (`src/lib/slide-model.ts`)

- Layout enum grows to the full PowerPoint built-in set (11): existing 8
  plus `content-caption`, `title-vertical-text`, `vertical-title-text`.
- Theme gains per-script fonts: heading/body East Asian + complex script.
- `slidePlaceholderSchema`: id, type (title / body / content / text /
  picture / chart / table / smartart / media / onlineImage / date /
  footer / slideNumber), prompt text, geometry (inches, authored
  13.333×7.5), font size, alignment.
- `slideLayoutDefSchema`: id, name, built-in layout key or null,
  placeholders, show-in-gallery, hide-background-graphics.
- `slideMasterSchema`: id, name, preserve flag, theme, background fill,
  master shapes (background graphics), title style + body level styles
  1–9 (font, size, colour, bold, bullet/numbering per level), default
  text-box / shape / line styles, layouts.
- Handout master (slides-per-page, header/date/footer/page-number
  placeholders, background, theme) and notes master (slide-image/body/
  header/date/footer/page-number placeholders, background, theme).
- Slide gains `masterId` + `layoutId` (empty = deck default / built-in
  `layout`); deck gains `masters`, `activeMasterId`, handout/notes
  masters. `ensureMasters` synthesises the default master (deck theme +
  11 built-in layouts) for legacy decks — never persisted implicitly.

## Engine (`src/lib/slide-masters.ts`, pure)

- Master CRUD: insert, duplicate (with layouts), rename, delete
  (refused when preserved or last master; slides fall back), preserve
  toggle, delete-unused (unpreserved + unreferenced), apply master to
  selected/all slides (theme + background + master graphics propagate).
- Layout CRUD per master: insert blank/custom, duplicate, rename,
  delete (slides fall back to Title and Content), show/hide in gallery.
- Placeholders: insert any type, remove, reposition/resize, prompt edit
  on layout or master; master title/body/date/footer/slide-number set.
- Slide creation from a layout definition (built-in or custom) and
  layout reflow: switching layout maps title/body/content by type and
  order, keeps every non-placeholder shape and any surplus placeholder
  content — no data loss.
- Propagation: master/layout edits re-apply placeholder geometry,
  title/body level styles and master graphics to slides using them;
  per-slide hide-background-graphics honoured.
- Themes in master view: apply theme/colours/fonts/effects/background
  style to a master; background styles 1–12 mapped to theme colours;
  slide size from master view (existing resize engine).
- `.thmx`: theme XML gains ea/cs script fonts both ways
  (`themeToXml` / `parseThemeXml` in slide-design); save/apply existing.
- Default styles: set-as-default from a shape (text box / shape / line),
  applied to newly inserted shapes.
- Handout/notes master edits: placeholders, background, theme,
  handout slides-per-page.
- Summary: masters/layouts/slides-per-master, unused, preserved.

## Server (`src/server/presentations.ts`, auto-MCP)

- `presentations.masterCatalogue`, `presentations.masterOp`
  (insertMaster / duplicateMaster / renameMaster / deleteMaster /
  preserveMaster / deleteUnusedMasters / applyMaster / insertLayout /
  duplicateLayout / renameLayout / deleteLayout / layoutGallery /
  placeholderInsert / placeholderRemove / placeholderMove /
  placeholderPrompt / masterTheme / backgroundStyle / defaultStyle /
  handoutMaster / notesMaster / applyLayout / summary).

## Panel (`SlideMastersSection`, inspector after View)

- Master list + layout thumbnails (mini placeholder maps), insert /
  duplicate / rename / delete / preserve, apply to slide/all, delete
  unused; layout insert/duplicate/rename/delete/gallery toggle, apply
  layout to current slide, new slide from layout.
- Placeholder editor for selected layout: type picker insert, prompt,
  geometry numbers, remove.
- Master theme picker + background styles 1–12 + slide-size presets.
- Handout master (per-page, placeholders) and notes master controls.
- Script fonts (Latin / East Asian / complex) for heading/body.
- Set-as-default from selected shape.

## Honest limits

- PPTX export still writes one theme/master part (pptxgenjs); multiple
  masters/layouts are preserved in the Dockflow model and propagate in
  the editor — multi-master PPTX parts stay §23.
- Master view is the inspector section + view-mode entry (slice 21),
  not a separate shell surface yet (§11.2 notes updated accordingly).
