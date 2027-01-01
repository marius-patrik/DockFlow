# Plan + contract: Illustrator-parity vector editor panel <!-- req:illustrator-editor-0001 -->

Preserved contract detail (former plan: illustrator-editor.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:illustrator-editor-0002 -->

Status: slices 1-10 landed 2026-12-27 (the maintainer picked WebGPU custom renderer + <!-- req:illustrator-editor-0003 -->
Clipper2 + HarfBuzz + MuPDF): panel `illustrator` (display name Vector),
scene model `packages/client/src/lib/illustrator/` (document version 2: appearance stacks
with multiple fills/strokes, solid/gradient/pattern paints, per-item
opacity/blend/visibility, full stroke style, global/spot swatches with
tints, graphic styles, recent colours; version-1 documents migrate on
load), WebGPU renderer with Canvas2D fallback (gradient/pattern vertex
sampling, blend batches, dash/cap/join/align/arrowhead stroke geometry),
pen/shape/text/eyedropper tools, Layers/Appearance/Swatches/Styles
inspector, server router `illustrator.*` (CRUD, Clipper2 boolean/offset,
HarfBuzz shaping, SVG import/export with gradient/pattern defs + metadata
round-trip, recolor/remap/harmony/used-colours) auto-exposed as MCP
tools, smoke `.dev/scripts/illustrator-smoke.ts`. Slice-2 partials: appearance
effects rows, drag reorder, gradient midpoint/annotator, pattern tilde
transform, eyedropper options, swatch list view, colour-panel sliders.
Slice 3 (path operations + transforms, parity 42/716): pure
`packages/client/src/lib/illustrator/path-ops.ts` (affine transforms, align/distribute,
transform-each, add-anchor subdivision, join/average, reverse, simplify
RDP+Catmull-Rom refit, clean-up, compound make/release, scissors,
shaper recognition, split-into-grid) + `pathfinder.ts` (full Pathfinder
set over Clipper2: unite/minus-front/minus-back/intersect/exclude/
divide/trim/merge/crop/outline with topmost-appearance pieces);
server `illustrator.pathfinder`/`outlineStroke`/`pathOp` + offset joins
(auto-MCP); compound `fillRule` in model/SVG/WebGPU hole triangulation/
Canvas2D; panel multi-select (Shift-click), pencil/curvature/shaper/
scissors tools, Pathfinder/Path/Transform/Align menus, transform-again,
arrow-key move. Slice-3 partials: Live Paint/Shape Builder, compound
shapes (live operands), offset as live effect, outline dashes/variable
width, simplify dialog, transform tools drag/pivot, knife. Slice 4
(Type, parity 53/714): character/paragraph attrs + styles in the model,
pure `packages/client/src/lib/illustrator/text.ts` (case, smart punctuation,
hyphenation, wrap, type-on-path placement with all five effects,
create-outlines, threading), server `packages/server/src/illustrator-text.ts`
(font registry over system fonts, HarfBuzz shaping with OpenType
features + variable axes, paragraph layout wrap/justify/align/indents/
lists/overflow, glyph browser) behind `illustrator.fonts`/`glyphs`/
`layoutText`/`layoutThread`/`createOutlines`/`textOp` (auto-MCP),
Type panel (Character/Paragraph/OpenType/Styles/Glyphs), point/area/
path/vertical tools, SVG live-text attrs round-trip; panel menus wired
into the toolbar contribution (they were built but unmounted).
Slice-4 partials: type inside closed path, touch type, text wrap,
area auto-size/rows-columns, spellcheck, tabs/keep options, style
redefine dialogs. Slice 5 (Brushes, symbols, masks, transparency,
parity 82/714): brush definitions in the document (calligraphic,
scatter, art, pattern, bristle; built-in artistic/borders/decorative
libraries, colourisation, seeded variation incl. captured pressure),
width points + profiles, paintbrush (B) and width (Shift+W) tools,
symbol definitions/instances (static/dynamic overrides, registration,
9-slice, symbolism tools, isolation editing), group nodes with
clipping groups and opacity masks, full 16 blend modes, transparency
panel + grid, expand appearance and vector flatten transparency.
One evaluated form (`packages/client/src/lib/illustrator/evaluate.ts`) feeds the
WebGPU renderer (fragment-shader clip/mask test), Canvas2D fallback
and SVG export (`<symbol>`/`<use>`, `<clipPath>`, luminance `<mask>`,
brush strokes expanded); server `illustrator.createBrush`/`applyBrush`/
`updateBrush`/`deleteUnusedBrushes`/`expandBrushStrokes`/`createSymbol`/
`placeSymbol`/`breakSymbolLink`/`replaceSymbol`/`redefineSymbol`/
`duplicateSymbol`/`deleteUnusedSymbols`/`symbolInstanceCount`/
`symbolism`/`expandSymbolSet`/`makeClippingMask`/`releaseClippingMask`/
`makeOpacityMask`/`releaseOpacityMask`/`setOpacityMaskOptions`/
`setTransparency`/`expandAppearance`/`flattenTransparency` auto-MCP.
Slice-5 partials: art-brush overlap/between-guides evaluation, brush
and symbol library files, paintbrush fidelity options, live stylus
preview, symbol drag placement, mask thumbnail, group-isolated
blending and knockout compositing, raster flatten balance. Slice 6
(Effects + envelopes/blends/repeats, parity 94/714): live-effect stack
on `Appearance.effects` (warp 15 styles, distort & transform set,
convert to shape, offset/outline path effects, crop marks, stylize
set incl. scribble + arrowheads, transform copies, puppet warp pins;
shadow/glow/feather evaluate as vector silhouettes, rasterize and
SVG-filter parameters ride the stack), envelope (warp/mesh/top
object), blend (smooth colour/steps/distance, spine, reverse,
replace spine) and repeat (radial/grid/mirror, live source) as group
containers evaluated through the same evaluated form as renderer,
SVG export (evaluated geometry; raster-effects resolution in
metadata) and Expand Appearance; warp tool group + reshape + blend
and puppet tools on canvas, Effects panel with per-effect parameter
editors and envelope/blend/repeat controls, Effect + Object menus,
document raster-effects resolution (default 300 ppi, warning on
change); server `illustrator.applyEffect`/`updateEffect`/
`removeEffect`/`moveEffect`/`makeEnvelope`/`updateEnvelope`/
`releaseEnvelope`/`makeBlend`/`updateBlend`/`reverseBlend`/
`replaceBlendSpine`/`makeRepeat`/`updateRepeat`/`warpBrush`/
`setRasterEffectsResolution` auto-MCP. Slice-6 partials: on-canvas
envelope/repeat/spine handles, puppet pin depth order, effect
gallery dialog, free-distort corner dialog, raster-effects pipeline
and Photoshop-style raster effects, SVG filter library/XML, 3D and
Pathfinder effects, per-fill/stroke effect targeting.
Slice 7 (Formats + prepress, parity 112/714): document colour mode,
bleed and Document Info/XMP metadata in the model; pure prepress
engine `packages/client/src/lib/illustrator/prepress.ts` (content format detection,
separations plates + ink readout, preflight, print range/tiling/marks
geometry, colour-mode conversion with gamut-shift report, statistics,
XMP build/parse, package report) and EPS/DXF codecs
`packages/client/src/lib/illustrator/formats.ts` (DSC EPS write with CMYK/spot/marks,
operator-subset EPS read incl. legacy AI, R2000 DXF write/read, every
import returns an itemised conversion report); server
`packages/server/src/illustrator-formats.ts` renders PDF with pdf-lib (already
in the stack — no new dependency): seven presets incl. PDF/X-1a/X-3/X-4
with declared FOGRA39 output intent, trim/bleed boxes, printer's
marks, overprint/transparency ExtGStates, XMP stream; .ai/.ait write
is PDF-compatible artwork plus Dockflow private editing data
attachment and reopens losslessly, foreign PDF artwork extracts from
the content stream; SVGZ, raster export via sharp, print plan +
print PDF through the same renderer, package zip; Prepress panel
(setup/separations/preflight/print/export/import); server
`illustrator.exportPdf`/`exportAi`/`importFile`/`exportEps`/
`exportDxf`/`exportSvgz`/`exportRaster`/`separations`/`preflight`/
`printDocument`/`packageDocument`/`documentSetup` auto-MCP.
Slice-7 partials: DWG decoder decision, ICC profile stream, PDF
images/shadings/multi-page, PSD/BMP/TGA raster, canvas tiling +
flattener highlight previews, physical printer selection.
Slice 7 (Formats + prepress, parity 112/714) and slice 8 (Trace,
perspective, data, automation, parity 144/714): placed-image node kind
(embedded/linked, crop, link health, effective ppi; DOM overlay +
Canvas2D pixels + SVG `<image>`), deterministic Image Trace
(median-cut quantisation, connected regions, boundary rings, RDP
simplification; all named presets, abutting/overlapping, server sharp
decode), perspective grid (one/two/three-point presets, plane quads,
attach re-projection, overlay), measure + live linear/angular/radius
dimensions, variables/data sets (visibility/text/linked-file/graph-data
bindings, capture/apply, variable-library XML round-trip, batch SVG
export zip), graphs (nine types generated as editable groups, TSV/CSV
data, transpose, ungroup), actions (record/play/step/stop/conditional,
action-set JSON, batch over data sets) and a sandboxed Dockflow script
API (line language, no eval); server `illustrator.placeImage`/`links`/
`updateLink`/`traceImage`/`perspectiveAttach`/`measure`/
`upsertDimension`/`variables`/`variablesXml`/`batchExportDataSets`/
`graph`/`actions`/`runScript` auto-MCP, Trace & Data sidebar panel.
Slice-8 partials: Edit Original round-trip, trace progress/cancel and
outlines preview rendering, perspective tool keybindings + in-plane
move/scale, ruler/grid canvas rendering, graph cell-grid editor,
Monaco script editor, ExtendScript compatibility. Slice 9 (3D + web/
export + polish, parity 176/714): 3D live effects on the appearance
stack (extrude & bevel / revolve / inflate / rotate, position presets,
directional lighting, material roughness/metalness, surface modes,
vector/raster output, map-art symbol on the front face) evaluated as
shaded faces through the one evaluated form; Export for Screens +
Asset Export (scale/width/height/fit rows, suffixes, naming
templates), slices + image maps, Save for Web (palettes, colour
table, JPEG/SVG options, 2-up/4-up compare), icon presets, batch zip
+ export history/re-export, copy/paste SVG, animated SVG, alt text/ <!-- req:illustrator-editor-0004 -->
decorative/hyperlinks in SVG export, colour-vision simulation, <!-- req:illustrator-editor-0005 -->
contrast checker, accessibility tree; workspace presets + custom
workspaces, shortcut set with rebind/conflicts/export/import,
preferences schema, Properties/Control contents engines; server
`illustrator.exportForScreens`/`collectAsset`/`exportAssets`/
`makeSlices`/`updateSlice`/`exportSlices`/`saveForWeb`/`exportIcons`/
`batchExport`/`reExport`/`copyAsSvg`/`pasteSvg`/`exportAnimatedSvg`/
`setWebAttributes`/`accessibility`/`workspaceData`/`importShortcuts`
auto-MCP, Export + Workspace sidebar panels, canvas zoom to 6400%.
Slice-9 partials: canvas slice tool, colour-table edit UI, PDF link
annotations/tagging, batch progress, dock/float panel UI, tools-rail
relayout, Properties/Control surfaces, tabbed shortcuts dialog,
preference wiring beyond schema + headline controls, live DOM
accessibility tree. Slice 10 (Artboards + layers, parity 204/714):
document model gains layers/sublayers (nodes carry `layerId`, template/
print/dim/preview/outline/colour, layer comps, paste-remembers-layers),
active artboard/layer, user artboard presets and per-board centre/cross/
video-safe/fade/bleed/slug options (older documents migrate in
`normalizeDocument`); pure engine `packages/client/src/lib/illustrator/structure.ts`
(presets, create/duplicate/delete/reorder/rearrange/fit/convert/release,
range syntax, paste-on-all, snap, navigation, zoom-to-fit, guide rects,
layer tree/effective state, merge/flatten, isolate, release-to-layers
sequence/build, collect/send, group/ungroup/arrange, comps, paste with
layer remapping); evaluation honours hidden/template-dim/outline layers
and print export drops non-printing layers; SVG export/import round-trips
artboards + layers via metadata + per-node layer groups; Artboard tool
(Shift+O: drag-create, click preset, Alt-click duplicate with artwork,
drag-move with snap + live readout, Shift = board only) with canvas
overlay (active board, bleed, video-safe, centre/cross, numbering);
Artboards + Layers sidebar panel; server
`illustrator.artboards/createArtboard/duplicateArtboard/deleteArtboard/
updateArtboard/moveArtboard/reorderArtboard/rearrangeArtboards/
fitArtboard/convertRectangleToArtboard/releaseArtboards/
navigateArtboard/pasteOnAllArtboards/layers/createLayer/updateLayer/
duplicateLayer/deleteLayer/mergeLayers/isolateLayer/releaseToLayers/
collectInNewLayer/sendToLayer/arrangeNode/groupNodes/ungroupNode/
lockAllAbove/layerComp/pasteNodes` auto-MCP. Slice-10 partials:
resize handles, modal options/rearrange dialogs, per-board rulers,
disclosure collapse, selection-square drag, canvas selection colour,
clipboard paste wiring, layer fills/effects/knockout. Slice 11
(Selection & path editing, parity 226/714): pure engines
`packages/client/src/lib/illustrator/selection.ts` + `selection-transform.ts` (Select
menu all/artboard/inverse/reselect, Same 12 criteria, Object 7 criteria,
Magic Wand tolerance options, marquee/lasso objects+anchors, group
ascent, saved selections in the document, lock/hide, delete
object/anchor/segment semantics, anchor move, clipboard
copy/cut/paste front/back/in-place/centred with paste-remembers-layers,
move-dialog distance/angle, Transform Again with copy, bounding-box
handles resize/flip/rotate/shear, Transform-panel numeric X/Y/W/H/
rotation/shear with 3×3 reference point, scale-strokes preference, hit
test with tolerance + path-only preferences, smart snap
anchor/centre/intersection/tangent/path, selection highlights,
find-by-name, zoom-to-selection, named-step history); Direct/Group/
Magic Wand/Lasso tools, marquee + Alt-copy drag, Select sidebar,
clipboard/selection shortcuts; server `illustrator.selectMenu/
selectSame/selectObject/magicWand/selectRegion/selectionQuery/
savedSelections/lockHide/deleteSelection/clipboard/transformSelection`
auto-MCP. Slice-11 partials: canvas anchor/handle dragging, renderer
anchor highlight + hover states, snap wiring into drags, named history
in the panel stacks, history as saved versions. Slice 12
(File/Home lifecycle, parity 253/714): pure engines
`packages/client/src/lib/illustrator/lifecycle.ts` + `lifecycle-templates.ts`
(intent presets Print/Web/Mobile/Film/Art, unit conversion incl.
ft/in + pica, new-document spec with artboard grid/orientation/
colour mode/raster/preview/linked bleed, template gallery with
categories + preview swatches + user templates, recent documents
pin/remove/clear/missing reconciliation, open-as-copy/read-only
sessions, save plans in-place/As/Copy with PDF-compatible/ICC/
linked-files/font-subset options and size/fidelity notes,
autosave due + recovery snapshot offer, close-prompt decision,
version snapshots + compare diff, document setup, assign-vs-
convert colour profiles with gamut-shift warning, document fonts
with missing flag + Find Font replace); File sidebar (new/
templates/recents/account documents/save/versions/info/setup/
fonts), dirty + read-only session state in the panel, autosave +
recovery snapshot wiring, unsaved-changes prompt on open; server
`illustrator.lifecycleCatalogue/newDocument/templateDocument/
savePlan/documentVersion/documentSetupFull/colourProfile/
documentFonts` auto-MCP. Slice-12 partials: share/co-editing
entry points, Export for Screens/Asset Export/Save for Web (§22),
modal New/Setup dialogs (sidebar surface), version preview
thumbnails, missing-font activation service. Slice 13
(Live Shapes + primitives, parity 273/714): shape nodes gain
`live` parameters (per-corner radii/types with link toggle, ellipse
pie start/end, star inner ratio, rotation; junk-repaired in
`normalizeDocument`); pure engine `packages/client/src/lib/illustrator/shapes.ts`
(rounded/inverted/chamfer corners, pie wedge, polygon/star vertex
rounding, arc/spiral/rectangular+polar grid/flare generators,
drag bounds Alt-centre/Shift-constrain, 45° line constrain,
arrow-key spec adjustment, tilde duplicate offsets, linked radii,
transform-stays-live, Expand Shape, geometric/preview bounds,
exact SVG rect/circle/ellipse/polygon/line elements wired into SVG
export); `transformNode` keeps shapes live under
move/scale/rotate/reflect (shear converts to path);
`viewPrefs.usePreviewBounds`; Rectangle/Rounded/Ellipse/Polygon/
Star/Line/Arc/Spiral/Grid/Flare tools with Alt/Shift/arrow/Space/~
drag modifiers and current-appearance inheritance; Shapes sidebar
(click-dialog creation for every primitive + Live Shape properties);
server `illustrator.createShape/dragShape/adjustShapeSpec/
updateShape/transformShape/expandShape/shapeProperties` auto-MCP.
Slice-13 partials: canvas corner/pie/side/transform widget dragging,
star Ctrl-drag inner radius, shell-wide preview-bounds consumers.
Slice 14 (Drawing Tools, parity 296/714): pure engine
`packages/client/src/lib/illustrator/drawing.ts` (pen click-corner/drag-smooth/
Alt-break anchors, continue-from-endpoint + close-on-start,
add/delete/convert anchor preserving curve shape, curvature fit
with corner marks + move/add/remove editing, pencil
fidelity/smoothness/fill-new/keep-selected/edit-selected-within-range/
close-near-start, smooth relaxation, path-eraser section removal,
join-tool endpoint brush + close, knife freehand/straight polygon
split, blob-brush elliptical-nib outline + compound merge, eraser
even-odd hole / open-section removal, Draw Normal/Behind/Inside
insertion with clipping container, snap to point/grid/pixel/glyph,
smart alignment/anchor guides, constrain-angle preference, stylus
pressure/tilt/rotation nib maths); Pen/Curvature sessions with
rubber-band + guides overlay and precise cursor, Add/Delete/Anchor
Point, Smooth, Path Eraser, Join, Blob, Eraser and Knife tools,
Drawing sidebar (options + mode picker, persisted); server
`illustrator.drawingOptions/penPath/anchorPoint/curvaturePath/
pencilPath/smoothPath/pathEraser/joinTool/knifeTool/blobBrush/
eraserTool/drawingSnap` auto-MCP. Slice-14 partials: Shaper
scribble/edit, Shape Builder and Live Paint (§3 remainder),
intersection/tangent smart guides, exact brush preview, pencil
stylus width. Slice 15 (Shape Builder / Live Paint / Shaper,
parity 306/714): planar face engine `packages/client/src/lib/illustrator/
live-paint.ts` — Clipper2 divide of gap-bridged closed rings into
faces (hole rings reattached), source edges split at crossings
with stroke inheritance, group model `livePaint`/`shaper` specs
with junk-repair normalisation and evaluated rendering (painted
faces under stroke-only sources, painted edges last); Shape
Builder drag-merge with current fill, Alt-click delete, gap
detection, Shift+Alt colour pick (Alt deletes here); Live Paint
Bucket create/fill faces/stroke edges, gap options
small/medium/large/custom with paint stopping at bridged gaps,
Live Paint Selection face/edge select + recolour, expand with
merge-adjacent-same-fill, release, hover face/edge highlight;
Shaper recognised shapes join a Shaper group, scribble combines
crossed shapes or deletes the region in one, sidebar edit
move/resize/recolour; Paint sidebar; server
`illustrator.shapeBuilder/livePaintMake/livePaintHit/
livePaintPaintFace/livePaintPaintEdge/livePaintGap/
livePaintExpand/livePaintRelease/paintPick/shaperGroup/
shaperScribble/shaperEdit` auto-MCP. Slice-15 partials: faces
are flattened-ring geometry (curves become dense polygons in
painted output), Live Paint groups do not reflow when source
paths are edited in isolation (re-make or change gap to
recompute), no per-face pattern/gradient paint UI (paint value
supports it). Slice 16 (Drawing-tools completion, parity
311/714, §3 complete): engine `packages/client/src/lib/illustrator/
drawing-finish.ts` — path intersections (flattened Bézier
crossings, same-chain vertex meetings excluded), tangent hints
(handle + per-segment corner tangents), complete Smart Guides
with diagonal from/to endpoints + markers, snap priority
anchor > intersection > tangent > glyph > grid > pixel honoured
by every discrete-point tool (pen, curvature, shapes, line,
type, scissors, anchor tools, artboard, free transform),
Pencil stylus pressure variable-width profile committed on the
stroke (`widthPoints` + `pressureSamples`, toggle in Drawing
sidebar), exact in-progress stroke preview (variable-width /
blob / eraser outline in current paint, same geometry the
finished stroke commits), Free Transform tool (E) with
bounding-box handles: corner/side scale (Shift proportional,
Alt from centre, flip past edge), outside-corner rotate
(Shift 15°), Ctrl+side shear, Ctrl+corner perspective,
Alt+corner distort; server `illustrator.strokePreview/
freeTransform` + completed `drawingSnap` (guides +
intersections) and `pencilPath` pressures auto-MCP.
Slice-16 partials: perspective/distort is the affine map
through the dragged corner (exact at that corner, not a true
projective warp of interior points); freehand stroke interiors
do not snap point-by-point (discrete points and stroke
endpoints' tools do). Slice 17 (§4 Shapes completion):
canvas Live Shape widgets as a pure engine
(`packages/client/src/lib/illustrator/shape-widgets.ts`) — widget descriptors
+ hit-test + drag application shared client/server: rectangle <!-- req:illustrator-editor-0006 -->
corner widgets (drag sets per-corner radius, click cycles <!-- req:illustrator-editor-0007 -->
round/inverted/chamfer, linked radii follow), ellipse pie
start/end widgets (Alt mirrors symmetrically), polygon
side-count + corner-radius widgets, star inner-radius widget
(Alt snaps to straight sides), line endpoint length/angle
widgets (Shift constrains 45°), and bounding-box transform
widgets on the shape (corner/side scale, Shift proportional,
Alt from centre, flip past edge; radii scale, shape stays
live). Star creation: Ctrl-drag freezes the outer radius and
sets the inner radius from pointer distance, Alt gives
straight sides. Preview/geometric bounds preference
(`viewPrefs.usePreviewBounds`) feeds the shared bounds
consumers: `nodeBounds`/`boundsOf` accept a bounds mode
(preview pads by half the widest visible stroke), selection
bounds + free-transform handles honour it. Server
`illustrator.shapeWidgets/shapeWidgetDrag` auto-MCP.
Slice 18 (§5 Selection canvas completion): engine
`packages/client/src/lib/illustrator/direct-selection.ts` — anchor/handle/segment
hit testing (anchors win over segments, curved segments hit where
drawn), hover anchor per preference, Shift anchor toggling,
direction-handle dragging with smooth mirroring (Alt breaks),
segment dragging, selection overlay model (bounding box + 8
handles + rotate zones + filled/hollow anchors + handle lines +
segment highlights), bounding-box hit zones, smart-guide snapped
drag deltas. Panel: Direct Selection click/drag anchors, handles
and segments, anchor marquee, Delete segment/anchors, arrow nudge
anchors; Selection-tool bounding-box dragging (resize/flip,
Shift proportional, Alt from centre, Ctrl side shear, outside-
corner rotate with Shift 15°); object/anchor drags smart-snap;
named undo/redo steps for commits and drag transactions. Server
`illustrator.directSelection/directEdit` auto-MCP. §5 remainder:
Edit Colors/Edit Original entry points, history as document
versions (§1). Slice 19 (§6 Path Operations): engine
`packages/client/src/lib/illustrator/path-operations.ts` — Pathfinder options
(precision snap, redundant-point removal, divide/outline unpainted
removal) applied in the server `pathfinder` procedure, ring
sanitising for boolean robustness (bowtie/coincident/sliver/hole),
live compound shapes (group `compoundShape` spec, Alt-click shape
mode, change-op/expand/release, evaluated from stored rings),
Simplify options (curve precision, angle-threshold corner
protection, straight lines, auto-simplify, anchor counts,
show-original ghost), Average H/V/both, Reverse + direction
readout, Split into Grid (gutters/total/guides), Make/Release
path-shaped guides, Trim Marks (selection/artboard), Expand
Gradient to bands/rings. New Path sidebar tab; server
`illustrator.pathfinderOptions/compoundShape/simplifyPath/
averageReverse/splitIntoGrid/pathGuides/trimMarks/expandGradient`
auto-MCP. §6 remainder: offset/outline live-effect depth, expand
toggles, blend/envelope/rasterize/flatten (§14/§16/§17 surfaces).
Slice 20 (§7 Appearance & Graphic Styles, parity 347/714): unified appearance rows
(`stackOrder` interleaves items/effects, opacity pinned bottom),
drag/Alt-drag/keyboard reorder syncing evaluation order,
object/group/layer targets with contained-artwork painting in
`evaluateDocument`, stroke width-profile/brush pickers, effect-row
re-edit, graphic-style link/redefine-propagate/options/libraries
(built-in sets + JSON export/import), default appearance for new
art. Server `illustrator.appearanceRows/appearanceRowOp/
appearanceCopy/appearanceTarget/graphicStyleOp/graphicStyleLibrary/
defaultAppearance` auto-MCP. §7 remainder: knockout interplay (§16),
eyedropper tool (§8).
Slice 21 (§8 Colour system depth, parity 361/714): colour definition in
CMYK/RGB/HSB/Web/Lab/Grayscale + gamut warning, spot alternates,
tint/registration/None swatches, merge/duplicate/options, built-in
+ JSON swatch libraries with persistent pins, harmony-linked colour <!-- req:illustrator-editor-0008 -->
groups, Colour Guide variations + limit-to-library, Recolor <!-- req:illustrator-editor-0009 -->
assign/reduce/convert/randomise, Edit Colours. Server
`illustrator.colourDefine/swatchOp/swatchLibrary/colorGroupOp/
colourGuide/recolorArtwork/editColors` auto-MCP. §8 remainder:
licensed colour books, eyedropper, gradient stops/freeform/mesh,
patterns, colour management/soft proof.
Remaining slices
per §7 (polish/co-editing). Positive statements only; this file is the
contract the code is built against. Feature scope is the checklist in
`.agents/requirements/illustrator.md` (714 boxes, 28 sections); parity means every
box checked + verified. Dependency picks marked **DECISION (maintainer)**
follow the standing rule: options with trade-offs first, install after
The maintainer picks. This plan installs nothing and implements nothing.

## Goal <!-- req:illustrator-editor-0010 -->

A Dockflow panel that edits vector artwork at Adobe Illustrator parity: <!-- req:illustrator-editor-0011 -->
artboards, Bézier drawing tools, appearance stacks with live effects,
process/spot/global colour with gradients/patterns, live type, brushes,
symbols, layers/isolation, transforms/envelopes/blends/repeats, image
trace, masks/transparency, 3D/distort/stylize effects, perspective,
variables, actions/scripts, print/prepress, and web/export-assets —
opening and saving `.ai`, `.svg`, `.eps`, `.pdf`, `.dxf`/`.dwg` and the
raster export set, in EN/CS/SK, fully keyboard-operable.

## 1. Panel contract <!-- req:illustrator-editor-0012 -->

### Identity and routing <!-- req:illustrator-editor-0013 -->

- Panel id: `illustrator`. Component: `packages/client/src/panels/IllustratorPanel.tsx`, <!-- req:illustrator-editor-0014 -->
  lazy-loaded + idle-prefetched like every panel; its chunk carries the
  canvas renderer and panel CSS, the shell carries none of it.
- Tab params: `{ path?: string, documentId?: string }`. `path` is a <!-- req:illustrator-editor-0015 -->
  workspace file; `documentId` is an account-stored document (Postgres).
  Exactly one is set; untitled documents start as `documentId` drafts.
- File routing: opening `.ai`, `.ait`, `.svg`, `.svgz`, `.eps`, `.pdf` <!-- req:illustrator-editor-0016 -->
  (as editable artwork), `.dxf`, `.dwg` routes to this panel. `.pdf`
  keeps its existing viewer route by default and gains an "Open as
  artwork" context/omnibar action that routes here; `.svg` gains an
  "Open as code" action routing to the Code panel (Monaco), and Code
  gains the inverse. Routing table entries live beside the existing
  Document/Sheet/Slide routing, one entry per extension.
- Pinned-apps placement, tab icon (Simple Icons / Lucide Animated <!-- req:illustrator-editor-0017 -->
  equivalent), and dirty-dot behaviour follow the shell contract; the
  panel registers no shell elements of its own.

### Chrome: toolbar, context, omnibar, keybindings <!-- req:illustrator-editor-0018 -->

- Content-focused panel, no secondary header/toolbar inside the panel. <!-- req:illustrator-editor-0019 -->
  Tools live in the titlebar through the contribution systems:
  - `useToolbarContributions(panelId, …)`: `menus` = File / Edit / <!-- req:illustrator-editor-0020 -->
    Object / Type / Select / Effect / View / Window (Illustrator menu
    structure, every command a stable action id `illustrator.<verb>`);
    `actions` = current-tool options + frequent commands (undo/redo,
    group, arrange, align, pathfinder quick ops, export); `status` =
    active artboard, zoom, cursor X/Y, selection count/bounds, colour
    mode, dirty/save state.
  - `useToolbarFocus({ panelId, key, type, label, actions })` from the <!-- req:illustrator-editor-0021 -->
    component owning selection state: focused targets are
    `vector-object`, `vector-anchor`, `vector-text`, `vector-artboard`,
    `vector-layer`, `vector-swatch`, each contributing its contextual
    actions (expand, outline stroke, make mask, edit symbol, …).
  - Context menu: target-aware via `ctxAttrs('vector-object', …)` + <!-- req:illustrator-editor-0022 -->
    `useContextActions([...], …)`; right-clicking artwork, an artboard,
    a layer row, or empty canvas yields that target's actions top-level,
    panel actions grouped in submenus. Customisable through the existing
    context-menu config (`general.contextMenu`) with no panel-specific
    mechanism.
  - Omnibar: `useOmnibarContribution` exposes every menu command, tool, <!-- req:illustrator-editor-0023 -->
    panel toggle, swatch/style/symbol by name (EN/CS/SK labels), plus
    "open recent artwork" and export presets. Commands run by action id,
    shared with toolbar/palette/keybinding dispatch.
  - Keybindings: every tool and command registers in <!-- req:illustrator-editor-0024 -->
    `packages/client/src/lib/keybindings.ts` under namespace `illustrator.*`, rebindable,
    with the Illustrator default set (V/A/Y/Q/M/L/T/Shift+T/B/G/K/Shift+L/
    I/H/Z/R/O/S/E/W/Shift+M/Shift+W/Shift+B/Shift+E/Shift+P/U/C, Cmd/Ctrl
    command set, F-keys for panels). Single-key tools are suppressed
    while typing in text objects or fields. Conflicts surface in the
    Keyboard Shortcuts dialog (§23 of the checklist).
- In-panel surfaces that stay are content: the canvas, the Tools palette <!-- req:illustrator-editor-0025 -->
  (a canvas palette, dockable/collapsible, single/double column — the
  Illustrator tools panel is content in the same sense as Diagram's
  canvas palettes), inspector sidebars (Layers, Appearance, Colour,
  Swatches, Character/Paragraph, Brushes, Symbols, Artboards, Links,
  Actions, Variables, Separations/Flattener preview, Properties,
  Control options), rulers/guides/grid overlays, isolation breadcrumb,
  find/replace bar. Inspector sidebars follow main-sidebar styling and
  behaviour; panel visibility/docking is workspace state (below).
- Tooltips through `Tip` (label + shortcut + rich description); animated <!-- req:illustrator-editor-0026 -->
  icons where an equivalent exists; `appearance.animateIcons` and
  reduced-motion honoured. Colour editing through `react-colorful`
  everywhere; no native colour inputs.

### Settings and profile layers <!-- req:illustrator-editor-0027 -->

- Settings namespace `illustrator.*` in the settings schema (typed, <!-- req:illustrator-editor-0028 -->
  per-account, localStorage + Postgres, "data everywhere"): units,
  keyboard increment, constrain angle, selection tolerance, anchor/handle
  display, smart-guide toggles, grid/guide colours, type increments,
  default colour mode/profile, raster-effects resolution, clipboard
  format, autosave interval, GPU-preview toggle, canvas colour.
- Profile layers (stackable themes/profiles, ADR-0024) carry: <!-- req:illustrator-editor-0029 -->
  workspace layout (inspector arrangement, tools palette shape),
  keyboard shortcut set, context-menu config, swatch/brush/symbol/
  graphic-style libraries, colour books selection, print/export presets,
  action sets. A profile folder ships these as files beside
  `context-menu.json` (e.g. `illustrator/workspace.json`,
  `illustrator/shortcuts.json`, `illustrator/libraries/*.json`), so a
  profile is a complete, portable Illustrator setup.
- Document-level state (colour mode, profiles, raster resolution, <!-- req:illustrator-editor-0030 -->
  artboards, guides, view) lives in the document, never in settings.

## 2. Document model <!-- req:illustrator-editor-0031 -->

Authoritative model lives on the server; the client holds a renderable <!-- req:illustrator-editor-0032 -->
view model + selection/tool state and receives scene-graph diffs.

<!-- req:illustrator-editor-0033 -->

```ts
type Id = string;                       // stable, server-issued
type Matrix = [number, number, number, number, number, number];

interface VectorDocument {
  id: Id; name: string; version: number;        // optimistic-concurrency base
  colourMode: 'cmyk' | 'rgb';
  profiles: { rgb: string; cmyk: string; gray: string; spot: string };
  rasterEffectsPpi: number;
  units: Unit; bleed: Insets; slug: Insets;
  artboards: Artboard[];                        // ordered, named, rect + preset
  layers: LayerNode[];                          // tree root = stacking order
  swatches: Swatch[]; colourGroups: ColourGroup[];
  gradients: GradientDef[]; patterns: PatternDef[];
  brushes: BrushDef[]; symbols: SymbolDef[];
  graphicStyles: GraphicStyle[]; characterStyles: TextStyle[];
  paragraphStyles: TextStyle[]; variables: VariableDef[];
  dataSets: DataSet[]; actions: ActionSet[];
  links: LinkRef[]; fonts: FontRef[]; metadata: XmpMetadata;
  guides: Guide[]; view: ViewState;             // per-artboard zoom/scroll
}

type Node =
  | LayerNode | GroupNode | PathNode | LiveShapeNode | TextNode
  | PlacedImageNode | SymbolInstanceNode | LivePaintNode
  | BlendNode | EnvelopeNode | RepeatNode | MeshNode | GraphNode;

interface NodeBase {
  id: Id; name: string; transform: Matrix;
  visible: boolean; locked: boolean; print: boolean;
  appearance: Appearance;                       // stack, see below
  altText?: { title?: string; description?: string; decorative?: boolean };
}

interface Appearance {
  opacity: number; blendMode: BlendMode;
  isolateBlending: boolean; knockoutGroup: boolean;
  items: AppearanceItem[];                      // paint order, bottom → top
  graphicStyleId?: Id;                          // link, breakable
}
type AppearanceItem =
  | { kind: 'fill';   paint: Paint; opacity: number; blendMode: BlendMode; visible: boolean }
  | { kind: 'stroke'; paint: Paint; stroke: StrokeProps; opacity: number; blendMode: BlendMode; visible: boolean }
  | { kind: 'effect'; effect: LiveEffect; visible: boolean };

type Paint =
  | { kind: 'none' }
  | { kind: 'colour'; colour: Colour }          // process/global/spot/tint
  | { kind: 'gradient'; gradientId: Id; transform: Matrix; stopsOverride?: GradientStop[] }
  | { kind: 'pattern'; patternId: Id; transform: Matrix };

type Colour =
  | { space: 'cmyk' | 'rgb' | 'lab' | 'gray' | 'hsb'; values: number[] }
  | { space: 'global'; swatchId: Id; tint: number }
  | { space: 'spot'; swatchId: Id; tint: number; alternate: Colour }
  | { space: 'registration' };
```

- **Scene graph**: document → layers → groups → objects; artboards are <!-- req:illustrator-editor-0034 -->
  frames over one shared canvas coordinate space (points, y-down in the
  model, converted at format boundaries). Every node carries a stable id
  that survives save/reopen, copy within the document (new ids on paste),
  and co-editing.
- **Paths**: subpaths of cubic Bézier segments; anchors carry in/out <!-- req:illustrator-editor-0035 -->
  handles + corner/smooth flag; compound paths carry fill rule +
  subpath direction. Live shapes store parameters (rect radii per
  corner, ellipse angles, polygon sides) and evaluate to paths.
- **Appearance stack**: ordered fills/strokes/effects per node, group, <!-- req:illustrator-editor-0036 -->
  or layer. Evaluation walks the stack bottom→top; each item renders
  the node's geometry (or the accumulated result, for effects) with its
  paint/opacity/blend. Multiple fills/strokes and effect ordering are
  model-level, not render tricks.
- **Live effects, non-destructive**: an effect is data <!-- req:illustrator-editor-0037 -->
  (`{ type: 'drop-shadow' | 'offset-path' | 'warp:arc' | '3d:extrude' |
  'raster:gaussian-blur' | …, params: {…} }`) evaluated by the server
  render pipeline in stack order. Source geometry is never mutated by an
  effect; Expand Appearance bakes the evaluated result into plain nodes
  as an explicit, undoable command. Envelopes, blends, repeats, Live
  Paint, compound shapes, dynamic symbols, and puppet warp are likewise
  live nodes wrapping source nodes.
- **Text**: story → paragraphs → runs, with character/paragraph style <!-- req:illustrator-editor-0038 -->
  links + direct overrides; layout (shaping, line breaking, hyphenation)
  is a server-computed cache keyed by story version + font set, shipped
  to the client as positioned glyph runs for rendering and caret math.
- **Commands**: every mutation is a named, serialisable command <!-- req:illustrator-editor-0039 -->
  (`path.moveAnchors`, `appearance.addFill`, `colour.recolour`, …) with
  inverse for undo, coalescing keys for drags, and author attribution.
  The command log is the history, the co-editing sync unit, the action
  recording format, and the script API surface — one mechanism.
- **Persistence**: document JSON (bounded-JSON validated at the tRPC <!-- req:illustrator-editor-0040 -->
  boundary, per typed-trpc contract) in Postgres per account, revisioned
  through the existing save queue with `baseUpdatedAt` preconditions;
  workspace files (`.ai`/`.svg`/…) are import/export serialisations of
  the same model. Large placed images and embedded fonts are blob
  attachments referenced by id, streamed, never inlined in diffs.

## 3. Rendering architecture <!-- req:illustrator-editor-0041 -->

- The client renders the server-evaluated scene: server sends evaluated <!-- req:illustrator-editor-0042 -->
  display list diffs (flattened path geometry per appearance item,
  positioned glyph runs, raster tiles for effects/placed images at
  preview resolution); client composites with pan/zoom/rotation of the
  view transform locally at display refresh rate.
- **DECISION (maintainer) — canvas renderer**: options in §5.1. The contract <!-- req:illustrator-editor-0043 -->
  either way: renderer is a pure function of (display list, view
  transform, selection/tool overlay state); overlays (anchors, handles,
  guides, smart-guide hints, bounding box) render in a separate pass
  above artwork; hit testing uses server-issued spatial index + local
  geometry for anchors/handles.
- Colour-managed preview: display list carries colour values + document <!-- req:illustrator-editor-0044 -->
  profiles; client applies the display transform for the screen profile,
  overprint/proof/separations previews are server-computed plate/ink
  simulations shipped as tiles (exactness over client approximation).
- Preview tiers: interaction preview (client-composited, simplified <!-- req:illustrator-editor-0045 -->
  raster effects) → settled preview (server tiles at document raster
  resolution) → export/print render (server, full fidelity). The tiers
  share one evaluation pipeline with resolution/quality parameters, so
  what settles is what exports.
- Performance budgets inherit the app budgets: tool drag and typing <!-- req:illustrator-editor-0046 -->
  < 50 ms to paint (target one frame, 16 ms, for anchor/transform
  drags), panel open instant from prefetched chunk, shell unaffected
  (per-slice subscriptions; canvas state never re-renders the shell).

## 4. Server-processing split and latency tiers <!-- req:illustrator-editor-0047 -->

Binding rule: **all processing server-side, client frontend only** <!-- req:illustrator-editor-0048 -->
(ADR-0017). Geometry kernel, boolean/offset/stroke operations, colour
conversion and ICC transforms, text shaping/layout, image trace, raster
effects, 3D evaluation, separations/flattener, every import/export, and
batch runs execute on the server (Bun API + worker processes for heavy
jobs, progress + cancel over websocket). The client captures input,
echoes direct manipulation optimistically, renders the display list, and
reconciles server diffs.

Interactive path editing is the latency-critical surface; tiers: <!-- req:illustrator-editor-0049 -->

<!-- req:illustrator-editor-0050 -->

| Tier | Interactions | Contract |
|---|---|---|
| T0 local echo | anchor/handle drag, object move/transform drag, pen/pencil stroke in progress, marquee, pan/zoom | Client renders the gesture from the last server display list + local transform/geometry echo at frame rate; no server round-trip in the gesture loop. Gesture end (or throttled 50–100 ms during long drags) sends one coalesced command. | <!-- req:illustrator-editor-0118 -->
| T1 optimistic command | discrete edits: add/delete anchor, apply swatch, nudge, group, align, style apply | Client applies the predicted display-list change immediately, sends the command, reconciles on ack; server diff replaces prediction where they differ. | <!-- req:illustrator-editor-0119 -->
| T2 server-evaluated | boolean/pathfinder, offset, outline stroke, simplify, recolour, envelope/blend/repeat re-evaluation, text reflow | Client shows progress state on the affected objects (never a frozen canvas); result arrives as display-list diff. Target < 300 ms for typical selections on the VM; heavy cases stream partial results. | <!-- req:illustrator-editor-0120 -->
| T3 batch job | image trace, raster effects at full resolution, 3D render, separations/flattener preview, import/export, package, data-set batch | Background job with progress, cancel, and completion diff/notification; canvas stays fully editable meanwhile. | <!-- req:illustrator-editor-0121 -->

- Offline = queued commands replayed on reconnect with server-side <!-- req:illustrator-editor-0051 -->
  conflict resolution; the client holds no independent document engine.
- Co-editing rides the same command/diff channel: presence + remote <!-- req:illustrator-editor-0052 -->
  selection over websocket, per-user undo from the command log.
- Fonts, colour books, libraries, dictionaries are server assets; the <!-- req:illustrator-editor-0053 -->
  client receives subsets/rendered output (glyph runs, swatch colours,
  thumbnails), keeping the panel chunk inside bundle budgets.

## 5. Dependency options — DECISIONS for the maintainer <!-- req:illustrator-editor-0054 -->

Nothing below is installed by this plan. Each entry: options, trade-offs, <!-- req:illustrator-editor-0055 -->
and a recommendation to react to. Sizes are order-of-magnitude for the
panel chunk (lazy, prefetched; shell budget untouched).

### 5.1 Rendering: SVG DOM vs Canvas2D vs WebGL <!-- req:illustrator-editor-0056 -->

<!-- req:illustrator-editor-0057 -->

| Option | Strengths | Costs |
|---|---|---|
| SVG DOM | Free hit testing, accessibility tree, CSS blend modes, text rendering; display list maps 1:1 | DOM node count caps practical object counts (~5–10k nodes before interaction jank); per-frame attribute churn during drags; gradient/mesh/pattern fidelity quirks per browser | <!-- req:illustrator-editor-0122 -->
| Canvas2D | Fast enough for 10k+ paths, full control of paint order/blend, easy tiles/overlays, no DOM weight | Hit testing, text, and accessibility are hand-built (planned anyway: spatial index + glyph runs + a11y tree); blend modes via `globalCompositeOperation` subset; colour management manual | <!-- req:illustrator-editor-0123 -->
| WebGL (custom or via a 2D engine) | Highest path counts, GPU gradients/blurs, smooth zoom on huge art; matches xterm WebGL precedent | Largest build: tessellation of Bézier fills/strokes (stencil-and-cover or earcut-style), text atlas, pattern/mesh shaders; driver variance; longest path to first slice | <!-- req:illustrator-editor-0124 -->

Recommendation: **Canvas2D first** (fastest correct slice, overlay/hit <!-- req:illustrator-editor-0058 -->
machinery is renderer-agnostic), renderer behind an interface so a
WebGL backend slots in when object-count fixtures demand it. SVG DOM
only if the maintainer values free a11y/hit-testing over scale.

### 5.2 Scene graph / editor framework: Paper.js vs custom vs Fabric/Konva <!-- req:illustrator-editor-0059 -->

<!-- req:illustrator-editor-0060 -->

| Option | Strengths | Costs |
|---|---|---|
| Custom scene graph (this contract) | Model matches Illustrator semantics exactly (appearance stacks, live effects, spot colour, artboards); server owns the same model in TypeScript; no licence/maintenance surprise | Most code: geometry, hit testing, text layout integration all ours (mitigated by kernel choices §5.3/§5.6) | <!-- req:illustrator-editor-0125 -->
| Paper.js | Mature Bézier geometry, boolean ops, SVG import/export, scene graph, hit testing | Client-centric model fights server-authoritative split; appearance stacks/spot/artboards/text are foreign concepts layered on top; project pace slow; would run on server too (node-canvas shims) | <!-- req:illustrator-editor-0126 -->
| Fabric.js / Konva | Polished canvas object models, transforms, selection UX out of the box | Raster-design-tool semantics (no Bézier anchor editing depth, no appearance stacks, no print colour); model mismatch means fighting the framework at parity depth | <!-- req:illustrator-editor-0127 -->

Recommendation: **custom scene graph** shared client/server (one <!-- req:illustrator-editor-0061 -->
TypeScript model package inside the repo), borrowing algorithms, not
frameworks. Paper.js only as a geometry reference/prototype spike if
The maintainer wants a faster first demo over model fidelity.

### 5.3 Boolean / offset / stroke geometry <!-- req:illustrator-editor-0062 -->

<!-- req:illustrator-editor-0063 -->

| Option | Strengths | Costs |
|---|---|---|
| Paper.js geometry (server-side use) | Booleans + offset-adjacent ops proven on Bézier curves | Same adoption cost as §5.2; curve-boolean robustness edge cases documented | <!-- req:illustrator-editor-0128 -->
| Clipper2 (WASM build) | Extremely robust integer-coordinate clipping/offsetting, fast, MIT | Polygonal: curves flattened to polylines (precision vs point-count trade-off, re-fitting needed for clean anchors); WASM payload + build pipeline | <!-- req:illustrator-editor-0129 -->
| path-bool / kurbo-style curve booleans (Rust→WASM or TS ports) | True curve booleans, clean anchor output | Younger libraries; WASM toolchain on VM (no Rust currently — build on Mac or prebuilt artefact); smaller community | <!-- req:illustrator-editor-0130 -->
| Custom kernel | Exact control, integer-scaled robustness choices ours | Boolean robustness is a research-grade time sink; parity checklist §6 is unforgiving | <!-- req:illustrator-editor-0131 -->

Recommendation: **Clipper2 WASM on the server** for booleans/offset with <!-- req:illustrator-editor-0064 -->
adaptive curve flattening + anchor re-fitting, behind a kernel interface
so a curve-boolean engine can replace it per-operation. Flattening
tolerance is a document-visible quality setting, verified against
fixtures (§8).

### 5.4 PDF/EPS import and rendering (server) <!-- req:illustrator-editor-0065 -->

<!-- req:illustrator-editor-0066 -->

| Option | Strengths | Costs |
|---|---|---|
| Ghostscript | Full PostScript/EPS interpretation, PDF rendering, separations, ink coverage; the prepress reference | AGPL licence — distribution/commercial terms need the maintainer's call; heavyweight binary; output is rendered/converted, editable-artwork extraction is indirect (via PDF intermediate) | <!-- req:illustrator-editor-0132 -->
| Poppler (`pdftocairo`/`pdftohtml`/`pdftotext`) | PDF rendering + text/vector extraction paths, widely packaged | GPL; extraction fidelity for editable artwork is partial; no PostScript | <!-- req:illustrator-editor-0133 -->
| MuPDF (`mutool draw`) | Fast, high-quality PDF/EPS/XPS rendering, structured text/vector output (`stext`/SVG) | AGPL/commercial dual licence — same maintainer call as Ghostscript | <!-- req:illustrator-editor-0134 -->
| pdf.js (already in stack) | In-repo precedent, text extraction server-side today | Rendering/extraction depth below prepress tools; no EPS/PostScript; spot/overprint handling limited | <!-- req:illustrator-editor-0135 -->
| qpdf / pdf-lib (pdf-lib already server-side) | Structural PDF manipulation, page boxes, metadata, write path | No rendering/interpretation; complements, never replaces, an interpreter | <!-- req:illustrator-editor-0136 -->

Recommendation: **MuPDF or Ghostscript as the server interpreter** <!-- req:illustrator-editor-0067 -->
(licence decision is the maintainer's; both AGPL — fine for personal use,
commercial distribution needs the commercial licence or a swap),
pdf-lib/qpdf for structural write, pdf.js retained for lightweight
preview/text. EPS always converts through the interpreter to PDF
internals, then into the scene graph with an import report.

### 5.5 AI format strategy <!-- req:illustrator-editor-0068 -->

Modern `.ai` is PDF with Adobe private editing data (PGF) embedded; <!-- req:illustrator-editor-0069 -->
legacy `.ai` is EPS. Strategy, in order:

1. **Read**: parse the PDF layer (interpreter §5.4 + structural parse) <!-- req:illustrator-editor-0070 -->
   into the scene graph — artwork, spot colours, layers (OCGs),
   artboards (page boxes + trim/bleed), live text where fonts allow.
   Private PGF data is treated as opaque: preserved byte-for-byte on
   round-trip when the document is unedited, regenerated-or-dropped
   with an explicit import/export report entry when edited. No attempt
   to reverse-engineer PGF semantics beyond documented structures.
2. **Write**: emit PDF-compatible `.ai`: a valid PDF (our export <!-- req:illustrator-editor-0071 -->
   pipeline) carrying the artwork plus Dockflow's own editing data
   (scene-graph JSON) in a private stream, so Dockflow reopens its own
   files losslessly and Illustrator opens them as PDF artwork. "Preserve
   Illustrator editing capabilities" parity is therefore: full fidelity
   in Dockflow, artwork-level fidelity in Illustrator — stated plainly
   in the export dialog, never silently.
3. **Legacy EPS-based `.ai`/`.eps`**: interpreter conversion on read; <!-- req:illustrator-editor-0072 -->
   EPS write flattens transparency and reports every flattening.

Fidelity limits are itemised in §6; the import report is a checklist <!-- req:illustrator-editor-0073 -->
requirement (§26), not a nicety.

### 5.6 Font shaping and text layout <!-- req:illustrator-editor-0074 -->

<!-- req:illustrator-editor-0075 -->

| Option | Strengths | Costs |
|---|---|---|
| HarfBuzz WASM (server) | Reference OpenType shaping, variable fonts, complex scripts; same engine family as browsers/Adobe-class layout | WASM payload on server only (client receives glyph runs — no client cost); line-breaking/hyphenation still ours (or ICU) | <!-- req:illustrator-editor-0137 -->
| Browser text layout (client) | Zero deps, native shaping | Violates server-processing rule; layout differs per client; export/print would diverge from screen | <!-- req:illustrator-editor-0138 -->
| opentype.js + custom shaping | Pure TS, font parsing/glyph outlines for Create Outlines | Shaping correctness for complex scripts/OpenType features is a deep hole | <!-- req:illustrator-editor-0139 -->

Recommendation: **HarfBuzz WASM server-side** for shaping, plus <!-- req:illustrator-editor-0076 -->
server hyphenation dictionaries (EN/CS/SK) and our paragraph composer;
opentype.js-class parsing only if glyph-outline extraction needs it.
Fonts are server assets: upload/activate per account, subset on export.

### 5.7 Supporting choices (smaller, same discuss-first rule) <!-- req:illustrator-editor-0077 -->

- **Colour/ICC**: LittleCMS (WASM/native) vs custom matrix/shaper <!-- req:illustrator-editor-0078 -->
  profiles. Recommendation: LittleCMS server-side; ICC correctness is
  not a place to hand-roll. Licence MIT-style.
- **Image trace**: potrace (B&W, GPL) + custom colour quantisation vs <!-- req:illustrator-editor-0079 -->
  VTracer (Rust, MIT, colour) vs OpenCV contours. Recommendation:
  VTracer-class colour tracing server-side, potrace only if licence
  accepted; decision with §5.4 licence call.
- **DXF/DWG**: DXF is documented text — custom reader/writer feasible; <!-- req:illustrator-editor-0080 -->
  DWG needs LibreDWG (GPL) or ODA (commercial). Recommendation: DXF
  custom first, DWG behind the licence decision.
- **Raster effects**: server image pipeline (sharp/libvips precedent in <!-- req:illustrator-editor-0081 -->
  Node ecosystem) vs custom filters. Recommendation: libvips-backed
  pipeline for blur/halftone/texture-class effects at document ppi.
- **3D effects**: custom vector extrusion/revolve/inflate evaluation <!-- req:illustrator-editor-0082 -->
  (geometry, ours) vs three.js raster render. Recommendation: custom
  geometry for vector output parity; raster 3D materials are a later
  slice with their own decision.

## 6. File formats and fidelity limits <!-- req:illustrator-editor-0083 -->

- **Native**: account document (Postgres) and `.ai`-with-Dockflow-data <!-- req:illustrator-editor-0084 -->
  (§5.5) are the lossless forms. Everything else is an interchange
  serialisation with a fidelity report.
- **SVG**: near-lossless for paths/gradients/patterns/symbols/masks/ <!-- req:illustrator-editor-0085 -->
  blend modes/live text; appearance stacks flatten to layered elements
  with data attributes for Dockflow re-import; spot colour, overprint,
  CMYK, and most live effects export as documented approximations
  (effect → SVG filter or baked geometry, per export option).
- **PDF**: print-faithful (spot, overprint, transparency groups, ICC, <!-- req:illustrator-editor-0086 -->
  PDF/X presets, tagged structure); editing fidelity is artwork-level.
- **EPS**: flattened transparency, outlined-or-embedded fonts per <!-- req:illustrator-editor-0087 -->
  option, spot preserved; live effects baked. Report itemises each.
- **DXF**: geometry + layers + lineweights; colour/appearance/text <!-- req:illustrator-editor-0088 -->
  styling approximate by format nature. **DWG**: per §5.7 licence call.
- **Raster** (PNG/JPEG/TIFF/PSD/WebP): rendered server-side at chosen <!-- req:illustrator-editor-0089 -->
  resolution/colour/alpha; PSD writes layers.
- **Hard limits, stated positively as scope**: Pantone colour data is <!-- req:illustrator-editor-0090 -->
  licensed content — Dockflow ships the colour-book mechanism and
  user-importable libraries; Pantone libraries themselves arrive only
  under a Pantone licence or user-supplied files, and spot colours
  created by name+alternate-values work fully without it. Adobe
  proprietary effect internals (exact 3D materials/lighting, bristle
  brush rasterisation, Scribble randomness) are reimplemented to visual
  parity against fixtures, with parameter mapping documented per effect;
  byte-identical Adobe rendering is outside the contract. PGF private
  data follows §5.5. ExtendScript/VBA-class legacy scripting maps to the
  Dockflow script API (§20 checklist); legacy scripts run through a
  compatibility shim where the API surface overlaps, reported per script.

## 7. Sequencing slices <!-- req:illustrator-editor-0091 -->

Top-down against the checklist; each slice lands verified boxes only. <!-- req:illustrator-editor-0092 -->

1. **Foundation**: panel shell + routing (`.svg`/`.ai` open), scene <!-- req:illustrator-editor-0093 -->
   graph + command log + save queue, Canvas2D renderer + overlays,
   selection/direct-selection, pen + shapes, fill/stroke, artboards,
   layers/groups, undo. SVG import/export. (Checklist §2–§5 core, §13.)
2. **Appearance + colour**: appearance panel, multiple fills/strokes, <!-- req:illustrator-editor-0094 -->
   swatches (global/process/spot), gradients (linear/radial), patterns,
   colour panel/picker, graphic styles, stroke panel full. (§7–§9.)
3. **Path operations + transforms**: boolean kernel, pathfinder, <!-- req:illustrator-editor-0095 -->
   offset/outline/simplify/join/average, transform tools + panel,
   align/distribute, compound paths/shapes, Live Paint, Shape Builder,
   shaper/curvature/pencil family. (§3 rest, §6, §14 core.)
4. **Type**: point/area/path type, character/paragraph, OpenType, <!-- req:illustrator-editor-0096 -->
   styles, glyphs, touch type, threading/wrap, create outlines,
   EN/CS/SK dictionaries. (§10, §25.)
5. **Brushes, symbols, masks, transparency**: brush family + width <!-- req:illustrator-editor-0097 -->
   tool, symbols + symbolism tools, clipping/opacity masks, blend
   modes, knockout/isolation blending. (§11, §12, §16.)
6. **Effects + envelopes/blends/repeats**: live-effect stack evaluation, <!-- req:illustrator-editor-0098 -->
   distort/stylize/warp, envelope, blend, repeats, puppet warp, raster
   effects pipeline. (§14 rest, §17.)
7. **Formats + prepress**: AI read/write per §5.5, EPS/PDF import, <!-- req:illustrator-editor-0099 -->
   PDF/X export, separations/flattener preview, package, print dialog,
   DXF. (§1, §21, §26.)
8. **Trace, perspective, data, automation**: image trace, perspective <!-- req:illustrator-editor-0100 -->
   grid, measure/dimension, variables/data sets, actions, script API,
   graphs. (§15, §18–§20.)
9. **3D + web/export + polish**: 3D inflate/revolve/extrude, export for <!-- req:illustrator-editor-0101 -->
   screens/asset export/save-for-web/slices, workspaces/customisation
   depth, accessibility pass, co-editing hardening. (§17 3D, §22–§24.)

Dependency decisions gate slices: §5.1/§5.2/§5.3 before slice 1, <!-- req:illustrator-editor-0102 -->
§5.6 before slice 4, §5.4/§5.5 before slice 7, §5.7 items with their
slices.

## 8. Verification <!-- req:illustrator-editor-0103 -->

- Fixture corpus of Illustrator-authored files per checklist section; <!-- req:illustrator-editor-0104 -->
  structural round-trip diff (scene graph) + visual diff (server render
  vs Illustrator-exported PNG/PDF) + plate diff for separations.
- Kernel property tests: boolean/offset robustness on adversarial <!-- req:illustrator-editor-0105 -->
  geometry (coincident edges, slivers, self-intersections, holes).
- Latency measurement headlessly per tier (§4) on the live-client path; <!-- req:illustrator-editor-0106 -->
  numbers reported per slice, budgets from §3.
- `bun run verify` gates (Biome, tsc, bundle budgets) plus <!-- req:illustrator-editor-0107 -->
  `.dev/scripts/illustrator-smoke.ts` covering command log, save queue
  preconditions, import/export round-trips.
- A box flips to `- [x]` only in the change that lands + verifies it, <!-- req:illustrator-editor-0108 -->
  with the verification named inline.

## 9. Open decisions for the maintainer (summary) <!-- req:illustrator-editor-0109 -->

1. Renderer: Canvas2D-first (recommended) vs SVG DOM vs WebGL-first. <!-- req:illustrator-editor-0110 -->
2. Scene graph: custom shared model (recommended) vs Paper.js vs <!-- req:illustrator-editor-0111 -->
   Fabric/Konva.
3. Boolean kernel: Clipper2 WASM server-side (recommended) vs <!-- req:illustrator-editor-0112 -->
   curve-boolean WASM vs Paper.js geometry.
4. PDF/EPS interpreter + licence posture: MuPDF vs Ghostscript (AGPL) <!-- req:illustrator-editor-0113 -->
   vs pdf.js-only; commercial-distribution implications.
5. AI write strategy §5.5 (PDF + Dockflow editing data) — confirm. <!-- req:illustrator-editor-0114 -->
6. HarfBuzz WASM server shaping (recommended) — confirm. <!-- req:illustrator-editor-0115 -->
7. Colour/trace/DWG/raster/3D supporting picks (§5.7) with their slices. <!-- req:illustrator-editor-0116 -->
8. Pantone: mechanism-only until licence/user libraries (recommended <!-- req:illustrator-editor-0117 -->
   default) vs pursuing a licence.
