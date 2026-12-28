# Slide slice 21 contract — View (§11)

Off `origin/dev` (slice 20 §10 Review landed, parity 232/364). No new
dependencies, no profile special cases. Old decks parse unchanged (all
fields defaulted). Form follows function.

## Model (`src/lib/slide-model.ts`)

- Deck `viewSettings` (prefault): mode (normal / outline / sorter /
  notesPage / reading / slideShow / slideMaster / handoutMaster /
  notesMaster), notes pane show + height, comments pane show, ruler /
  gridlines / guides toggles, snap to grid / guides / shapes, grid
  spacing, display grid, grid default for new presentations, guides
  (id, orientation, position in inches, colour), zoom percent, fit to
  window, colour mode (colour / grayscale / blackAndWhite), outline
  show-formatting + collapsed levels, collapsed sections, sorter zoom,
  status-bar toggles (notes / comments), ribbon display, Quick Access
  Toolbar position, task-pane dock, Office theme, window arrangement.
- Shape `grayscaleSetting` (automatic / grayscale / lightGrayscale /
  inverseGrayscale / black / white / blackWithGrayscaleFill /
  whiteWithBlackFill / dontShow), default automatic.

## Engine (`src/lib/slide-view.ts`, pure)

- `viewCatalogue`, `normalizeViewSettings`, `viewSummary`,
  `statusBarModel` (slide x of y, language, comments, view, zoom).
- Outline: title/body lines with levels from `listLevels`,
  promote/demote a body line, move slide up/down, collapse/expand
  levels + collapse all, show-formatting flag.
- Sorter: per-slide timing, transition/animation/hidden/section
  indicators, multi-select summary, drag-reorder helper.
- Notes Page: slide + notes + header/footer model; notes pane
  show/hide/resize; comments pane show/hide.
- Reading view entry model (windowed show, navigation, Esc exit).
- Guides: add horizontal/vertical, move, delete, recolour; snap a
  point to grid/guides/shapes within threshold.
- Zoom: presets 50/66/100/200, custom clamp, fit-to-window percent
  from viewport, zoom-to-selection percent.
- Colour/Grayscale: per-object setting + effective preview filter
  (CSS filter string) per colour mode and object setting.
- Sections (§11.4): list with counts, add before slide, rename,
  remove (keep slides), remove with slides, collapse/expand + all,
  move section up/down (slides move), zoom-link inventory
  (summary/section/slide zoom shapes, return-to-zoom flags).
- Master-view + Macros entries point at §12/§21 catalogues honestly.

## Server (`src/server/presentations.ts`, auto-MCP)

- `presentations.viewCatalogue`, `presentations.viewOp`
  (settings / outlinePromote / outlineDemote / moveSlide / guideAdd /
  guideMove / guideDelete / guideColour / sectionAdd / sectionRename /
  sectionRemove / sectionRemoveSlides / sectionMove / sectionCollapse /
  grayscale / summary).

## Panel (`SlideViewSection`, inspector after Review)

- View mode picker, outline list with promote/demote/move/collapse,
  sorter summary, notes/comments pane toggles + notes height,
  ruler/gridlines/guides + snap + grid spacing, guide add/move/delete/
  colour, zoom presets/custom/fit/selection, colour mode + selected
  object grayscale setting, sections add/rename/remove/collapse/move,
  status-bar preview, ribbon/QAT/task-pane/theme/window settings.
- EN/CS/SK keys for every label.

## Honest partials (boxes stay open, annotated)

- View mode is deck state + inspector rendering; the canvas shell
  still renders Normal/Sorter/presenting surfaces (outline/notes-page/
  reading render in the View section, not as full shell surfaces).
- Master views and Macros are entries into §12/§21, not editors here.
- Ribbon/QAT/task-pane/window/theme settings persist on the deck;
  shell chrome adoption is the shell programme, not this slice.
- Grayscale preview is a CSS filter approximation, not print RIP.
