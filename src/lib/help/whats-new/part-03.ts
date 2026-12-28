/** What's-new entries, part 3 of 4 — merged by ../whats-new.ts. */
import type { WhatsNewEntry } from '../whats-new';

export const WHATS_NEW_PART: WhatsNewEntry[] = [
  {
    date: '2026-12-27',
    title:
      'Vector gradients go deep: draggable stops with midpoint diamonds, on-canvas annotator with the Gradient tool (G), radial focal point, freeform point/line gradients with spread, gradient mesh with the Mesh tool (U) and expand/release, stroke gradients within/along/across, dither, and global/spot stops with tint',
    surface: 'Vector → Appearance / Gradient',
  },
  {
    date: '2026-12-27',
    title:
      'UI zoom now spans 50-200% (was 80-150%): the Settings slider and the zoom shortcuts step through 50, 67, 75, 80, 90, 100, 110, 125, 150, 175 and 200 percent, scaling the whole interface independent of browser zoom',
    surface: 'Settings → Appearance / View zoom commands',
  },
  {
    date: '2026-12-27',
    title:
      'New Remote tab: connect Dockflow to your Tailscale tailnet (managed client, login or auth key), share it over HTTPS to open on any tailnet device by link or QR, manage peers/exit node/Funnel, and manage SSH hosts in the same place — peers become SSH hosts in one click',
    surface: 'Remote',
  },
  {
    date: '2026-12-27',
    title:
      'Document Design tab: theme, colour, font, effects, style-set and spacing galleries with live previews, custom theme colours/fonts, save and browse .thmx themes, watermark gallery and custom text/picture watermarks, page colour (fill/gradient/texture/pattern/picture) and page borders, set-as-default for new documents and reset',
    surface: 'Document → Design',
  },
  {
    date: '2026-12-27',
    title:
      'Global search, notifications and GitHub account settings in Repository now follow the app language (English, Czech, Slovak), including syntax help, notification grouping and SSH/GPG keys',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Music library health: duplicate groups with a scored keep-best pick, missing files with relink suggestions, corrupt-file quarantine, storage usage against your quota, and backup/restore of tracks and playlists',
    surface: 'Music → Library health',
  },
  {
    date: '2026-12-27',
    title:
      'Rename, branch-from-issue and create-pull-request dialogs now label their fields and explain an empty name or title (and a base branch equal to the head) instead of a silently disabled button',
    surface: 'Agent / Repository / Source Control',
  },
  {
    date: '2026-12-27',
    title:
      'Video performance & reliability: startup and seek budgets with sample assessment, live segment-cache usage against its cap, a 4K ladder fallback readout that states its reason, and a transcode cost estimate in CPU-seconds and watt-hours — all in the new Performance & reliability section',
    surface: 'Video',
  },
  {
    date: '2026-12-27',
    title:
      'Video privacy & safety: network poster/subtitle/CDDB fetching is opt-in and off by default, stream URLs in recents are stored with credentials masked, watch history clears per account, and a parental rating cap with PIN locks higher-rated items — all in the new Privacy & safety section',
    surface: 'Video',
  },
  {
    date: '2026-12-27',
    title:
      'Video now speaks VLC hotkeys: Space/S/F, arrow jumps (short, medium, long), volume and rate keys, aspect/crop/fit/zoom cycles, subtitle and audio track cycling with delay keys, Ctrl+T go-to-time, Ctrl+B bookmark, Ctrl+L A-B loop, Shift+S snapshot, Shift+R record and 0-9 percent seek — all rebindable in Settings, listed with conflict checks in the new Hotkeys section',
    surface: 'Video',
  },
  {
    date: '2026-12-27',
    title:
      'Video interface is yours to arrange: normal/minimal/fullscreen-controller view modes, toolbar control order and visibility, playlist columns with widths, docked sidebar sections, a codec/buffer/rate status line, and reduced-motion, high-contrast and colour-blind-safe options in the new Interface section',
    surface: 'Video',
  },
  {
    date: '2026-12-27',
    title:
      'Panel alignment and preferred colour themes: inset the bottom/top panel to center, left or right, and name a profile for dark and light so auto-detect colour scheme switches theme with your OS',
    surface: 'Settings → Layout / secondary panel',
  },
  {
    date: '2026-12-27',
    title:
      'Account control size is themeable: avatar size and shape, name and email text, row height and chevron are theme variables (macOS and ChatGPT get circular avatars, VS Code a tighter row)',
    surface: 'Settings → Theme / sidebar footer',
  },
  {
    date: '2026-12-27',
    title:
      'Vector colour goes deep: define colours in CMYK/RGB/HSB/Web/Lab/Grayscale with gamut warnings, spot alternates, tints, registration and None swatches, swatch libraries and harmony-linked groups, Colour Guide variations, and full Recolor / Edit Colours',
    surface: 'Vector → Swatches / Colour',
  },
  {
    date: '2026-12-27',
    title:
      'Vector, Image and 3D number fields keep their value while retyping: stroke width, font size, new-document and resize dimensions and object position/rotation/scale clear without committing, Esc undoes and decimal commas parse',
    surface: 'Vector / Image / 3D Model',
  },
  {
    date: '2026-12-27',
    title:
      'Code files, branches, tags and commits in Repository now follow the app language (English, Czech, Slovak), including blame/history, branch protection and revert/cherry-pick',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'PCB schematic hierarchy: place hierarchical sheets with pins, enter and leave subsheets by double-click or breadcrumb, create a sheet from the selection, sync sheet pins from hierarchical labels, and see intersheet references and hierarchy issues in the new Hierarchy section',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Workbench chrome settings: native title bar style, editor tabs multiple/single/none, editor actions in the title bar only or hidden, product icon theme override, and walkthroughs on first run on/off',
    surface: 'Settings → Layout / Workspace',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model world & light shaders: multiple worlds with Background/Sky/volume node graphs, Light Path splitting camera vs shadow backgrounds, mist settings, and node-based lights with Emission, Light Falloff and IES driving colour and energy by distance — viewport and baking follow the active world',
    surface: '3D Model sidebar → World & light shader',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model shader node groups: group nodes into reusable data-blocks with typed inputs/outputs, defaults and tooltips, nest them, ungroup or make single user, and export/import them as JSON assets (append or link)',
    surface: '3D Model sidebar → Material → Node groups',
  },
  {
    date: '2026-12-27',
    title:
      'PCB schematic wiring: draw wires orthogonal, at 45 degrees or free-angle with endpoint snapping and automatic junction dots, draw thick buses with aliases and bus entries so DATA[0..7] members connect, place local/global/hierarchical labels with shapes, and colour nets from the new Wiring section',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Colour values accept every CSS format: hsl(), lab(), named colours and color-mix() now work in theme variables and colour settings, with alpha carried in the value',
    surface: 'Settings → Theme / colour fields',
  },
  {
    date: '2026-12-27',
    title:
      'Document Draw: drawing canvas with ballpoint/pencil/highlighter/brush pens and a custom pen set, stroke/point/segment erasers, lasso select, ruler, ink replay, Ink to Shape, and server-side Ink to Math/Text recognition',
    surface: 'Document → Insert → Drawing canvas',
  },
  {
    date: '2026-12-27',
    title:
      'More number fields keep their value while retyping: document style sizes, page-number start, zoom and margins, repository wait timer and required reviews, shell-layout geometry, search context lines and 3D edit/UV/bake/shader fields — Esc undoes, decimal commas parse, typed units convert',
    surface: 'Document, Repository, shell edit, Search, 3D Model',
  },
  {
    date: '2026-12-27',
    title:
      'CAD number fields behave like numeric settings: component power and the max-mass filter clear to unset, face index, canvas calibration, feature parameters and extrude depth keep their value while retyping, Esc undoes and decimal commas parse',
    surface: 'CAD',
  },
  {
    date: '2026-12-27',
    title:
      'Disc navigation: Blu-ray playlists play in authored order with chapters and angle choice, DVD titles show chapters, angles, streams and real region coding from the IFO tables',
    surface: 'Video panel → Disc & capture',
  },
  {
    date: '2026-12-27',
    title:
      'Video extensions & control: import declarative source/playlist/metadata/filter extensions, resolve feeds to a queue, control playback from the omnibar or a paired phone remote',
    surface: 'Video panel → Extensions & control',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model baking: combined/diffuse/AO/normal/roughness and 14 bake types into image data-blocks, margin + UDIM + selected-to-active, bake all maps in one go',
    surface: '3D Model sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'Workbench behaviour settings: compact activity bar, Explorer type-ahead keyboard navigation (jump / highlight / filter), secondary sidebar default visibility, always-visible view actions, agent button in the command centre, and title bar auto/never/windowed visibility',
    surface: 'Settings → Layout / Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Workbench chrome settings: menu bar classic/compact/toggle/hidden, command centre and status bar switches, Explorer double-click expand, horizontal list scrolling, and simple/smart/off new-file naming (VS Code profile uses simple)',
    surface: 'Settings → Layout / Workspace',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model images & texture paint: generate blank/UV-grid/colour-grid images or upload, paint-slot layers per channel with blend modes, paint on the UV canvas, viewport + glTF textures',
    surface: '3D Model sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'Issue relationships, pull-request merge readiness and the changed-files diff in Repository now follow the app language (English, Czech, Slovak), including sub-issue progress, auto-merge and viewed-file tracking',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Image import workflows: drop or place files as embedded/linked smart objects, replace contents, load files into a stack, paste from the clipboard with a profile policy, import from a URL or video frames, and rasterise PDF/SVG placement at a chosen dpi',
    surface: 'Image → Import & place',
  },
  {
    date: '2026-12-27',
    title:
      'Image error and edge states: corrupt or truncated PSDs open as recovered copies, a document health report flags missing links/fonts, profile mismatches, transparency and ink limits, and every refusal offers actionable choices',
    surface: 'Image → Error, empty & edge states',
  },
  {
    date: '2026-12-27',
    title:
      'Explorer tree rows are fully themeable: row height (follows density), font size, radius, gap and indent-guide colour/width/offset are theme variables, and the VS Code profile gets its 22px square rows and guide stroke',
    surface: 'Explorer',
  },
  {
    date: '2026-12-27',
    title:
      'Codespaces, Copilot seats and the GitHub connect dialog in Repository now follow the app language (English, Czech, Slovak), including the one-time device code steps',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model shader nodes: add Noise/Checker/Voronoi and 60+ nodes, link them into Principled BSDF, mute/duplicate, live evaluated preview',
    surface: '3D Model sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'Editor syntax colours are fully themeable: constants, properties, parameters, namespaces, decorators, regexps and 16 more token kinds each have their own theme variable, and the VS Code profile matches Dark/Light Modern token colours exactly',
    surface: 'Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Editor breadcrumb bar is themeable: height, font, colours, separator and hover follow the theme; VS Code profile matches its 22px bar',
    surface: 'Code editor',
  },
  {
    date: '2026-12-27',
    title:
      'Vector appearance is now one stack: drag fills, strokes and effects into order (Alt-drag duplicates, keyboard works too), target object/group/layer, and graphic styles link, redefine, search and travel as libraries',
    surface: 'Vector → Appearance / Styles',
  },
  {
    date: '2026-12-27',
    title:
      'Music and Video number fields behave like numeric settings: clear safely without committing a fallback, Esc undoes, decimal commas parse, typed units convert (2s in a delay field, 1GB in the offline cap)',
    surface: 'Music / Video',
  },
  {
    date: '2026-12-27',
    title:
      'PCB and Image number fields behave like numeric settings: clear safely without committing 0 or a fallback, Esc undoes, decimal commas parse, arrows step',
    surface: 'PCB / Image',
  },
  {
    date: '2026-12-27',
    title:
      'Document Insert gains Symbols (font/subset/search/recently used, AutoCorrect assignment), Special characters, Emoji, and Equations — gallery, Alt+= linear editor with preview, and draw-a-symbol ink recognition',
    surface: 'Document → Insert',
  },
  {
    date: '2026-12-27',
    title:
      'CAD collaboration: share a design by email with view/comment/edit/admin roles or an expiring, password or public link; see who is in the design, pin comments with markup to faces, edges and components, check the design out for exclusive editing, and queue offline edits that sync with conflicts surfaced',
    surface: 'CAD → Collaboration',
  },
  {
    date: '2026-12-27',
    title:
      'The Insights, Packages and Releases tabs in Repository now follow the app language (English, Czech, Slovak), including traffic, package versions and the release editor',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Document picture and chart number fields behave like numeric settings: clear safely, Esc undoes, decimal commas parse, empty means natural size / Auto',
    surface: 'Document → Picture / Chart',
  },
  {
    date: '2026-12-27',
    title:
      'Terminal profiles: define named shells in Settings, pick a default or launch one from the Terminal menu; shell integration shows the working directory and last exit code (on in the VS Code profile)',
    surface: 'Terminal',
  },
  {
    date: '2026-12-27',
    title:
      'The Security tab in Repository now follows the app language (English, Czech, Slovak), including alerts, advisories, dependency graph and bypass requests',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Minimum target size is now a theme variable (stock 24px) flooring chrome buttons and every button; the layout geometry probe flags anything smaller, and the VS Code profile ships its 22px floor',
    surface: 'Theme / layout edit',
  },
  {
    date: '2026-12-27',
    title:
      'Image scripting API complete: full app/document/layer/selection/channel/path/guide/artboard/metadata object model in the sandbox, plugin permissions and install/update/enable/disable lifecycle, every area verified on a fixture',
    surface: 'Image → Scripting & plugin API',
  },
  {
    date: '2026-12-27',
    title:
      'Hovering pinned apps can show a preview card and jump list (Open/Focus, Close, Pin/Unpin); Windows profile ships both, macOS ships the preview',
    surface: 'Dock / taskbar',
  },
  {
    date: '2026-12-27',
    title:
      'CAD designs now keep a version history: every save is a version you can preview, compare, restore, branch and merge back, with referenced components pinnable to a version',
    surface: 'CAD → Versions & branches',
  },
  {
    date: '2026-12-27',
    title:
      'Vector Path tab: Pathfinder with options and Alt-click live compound shapes, Simplify with auto and show-original, Average/Reverse, Split into Grid, path guides, trim marks and Expand Gradient',
    surface: 'Vector → Path',
  },
  {
    date: '2026-12-27',
    title:
      'Music metadata depth: extended tags and artwork from your files, file-vs-database conflicts, tag write-back, MusicBrainz auto-tag and genre tree editing',
    surface: 'Music → Metadata',
  },
  {
    date: '2026-12-27',
    title:
      'Text boxes, Quick Parts, WordArt, drop caps, signature lines, date & time and embedded objects in Document: galleries, draw-to-size and linked text boxes, Building Blocks Organizer, WordArt transforms, sign-by-typing',
    surface: 'Document → Insert → Text box',
  },
  {
    date: '2026-12-27',
    title:
      'The Actions tab in Repository now follows the app language (English, Czech, Slovak), including workflow runs, logs, caches and billing minutes',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Camera Raw panels complete: point colour, AI subject/sky/people + depth masks, heal and red-eye spots, crop, lens profiles, guided upright, AI denoise — every panel verified on a reference photo',
    surface: 'Image → Camera Raw panels & verification',
  },
  {
    date: '2026-12-27',
    title:
      'CAD number fields behave like numeric settings: clear safely, Esc undoes, decimal commas parse, values clamp and format on blur',
    surface: 'CAD',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model inspector number fields behave like numeric settings: clear safely, Esc undoes, values format on blur',
    surface: '3D Model',
  },
  {
    date: '2026-12-27',
    title:
      'Slide and Vector inspector number fields behave like numeric settings: clear safely, Esc undoes, values clamp and format on blur',
    surface: 'Slide / Vector',
  },
  {
    date: '2026-12-27',
    title:
      'Headers, footers and page numbers in Document: galleries, three-zone editing with field tokens, different first/even pages, roman/letter formats, start-at and chapter numbering',
    surface: 'Document → Insert → Header',
  },
  {
    date: '2026-12-27',
    title:
      'PCB schematic editor: shift-click and drag-box multi-selection, find and replace, align/distribute, block rotate/mirror/duplicate, an inspector for the selection, hover net highlighting, zoom presets and named undo/redo',
    surface: 'PCB → Schematic',
  },
  {
    date: '2026-12-27',
    title:
      'Issue and pull request threads in Repository now follow the app language (English, Czech, Slovak), including review, labels and timeline',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'PCB graphics: board outline from DXF/footprint/graphic with area readout, dimensions, QR/Code 39/EAN-13 barcodes, stackup and drill tables, reference images and origin markers',
    surface: 'PCB → Graphics & outline',
  },
  {
    date: '2026-12-27',
    title:
      'Form spacing is themeable: input, textarea and select padding plus label/field/group gaps are theme variables (VS Code profile ships tighter forms)',
    surface: 'Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Theme editor: structured controls for shadows, fonts and keywords, plus where each variable is used',
    surface: 'Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Window backdrop tint follows your accent (mica) and the sidebar gets its own material (vibrancy), both as theme variables',
    surface: 'Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Concentric corners: dock buttons and the omnibar badge/submit disc now derive their radius from the surface around them, so squarer profiles stay square all the way in',
    surface: 'Settings → Theme',
  },
  {
    date: '2026-12-27',
    title:
      'CAD documents & projects: templates (direct modelling, sheet metal, drawing, manufacturing, electronics), searchable library with pinned/recent/trash, properties, document units, autosave recovery',
    surface: 'CAD',
  },
  {
    date: '2026-12-27',
    title:
      'Editor settings: default file encoding, hot-exit draft restore, watcher exclude globs, and optional current-line git blame annotation',
    surface: 'Code / Settings → Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Shape, SmartArt and one-time-password number fields behave like numeric settings: clear safely, Esc undoes, values clamp and format on blur',
    surface: 'Document / Keychain',
  },
  {
    date: '2026-12-27',
    title: 'Cast to DLNA TVs and share your library over DLNA, with Chromecast/AirPlay pickers',
    surface: 'Video panel → Cast & DLNA',
  },
  {
    date: '2026-12-27',
    title:
      'Music formats: WMA/APE/DSD/ALAC and friends play via server transcode, hi-res badges, codec info and chapters, downloads in Opus/AAC/MP3 at your quality',
    surface: 'Music → Formats',
  },
  {
    date: '2026-12-27',
    title:
      'Vector direct selection: drag anchors, direction handles and segments on canvas, bounding-box resize/rotate/shear handles, smart-snapped drags, named undo steps',
    surface: 'Vector',
  },
  {
    date: '2026-12-27',
    title:
      'Live Shape canvas widgets: drag corner radius, pie angles, polygon sides, star inner radius and line endpoints on the canvas; preview-bounds preference',
    surface: 'Vector',
  },
  {
    date: '2026-12-27',
    title:
      'Explore, Wiki, Discussions and Gists in Repository now follow the app language (English, Czech, Slovak)',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Charts in Document: 26 chart types with an embedded data grid, elements, Quick Layouts, axis/series formatting, filters and linked-data refresh',
    surface: 'Document → Insert → Chart',
  },
  {
    date: '2026-12-27',
    title:
      'VS Code settings: file associations for editor language, Explorer file nesting (compiled output under its source), git autofetch',
    surface: 'Settings → Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Music settings depth: library roots with scheduled scans, track column defaults, autoplay similar when the queue ends, more rebindable shortcuts',
    surface: 'Music → Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Music privacy: protections and licences in one place, upload validation, rate-limited sources, export or delete all your music data',
    surface: 'Music → Privacy',
  },
  {
    date: '2026-12-27',
    title:
      'Music at scale: virtualised lists, paged server search with timing, artwork thumbnail cache, resumable folder scans',
    surface: 'Music → Performance',
  },
  {
    date: '2026-12-27',
    title:
      'Image filter gallery complete: all 115 Photoshop filters (Blur Gallery, Artistic, Brush Strokes, Sketch, Texture and more), each verified destructive + smart + masked',
    surface: 'Image → Filter gallery & verification',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model materials: material slots with per-face assignment, full Principled BSDF controls, preset library (glass, gold, car paint, skin…), preview thumbnails',
    surface: '3D Model sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'SmartArt in Document: 24 layouts across list/process/cycle/hierarchy/relationship/matrix/pyramid/picture, text pane with promote/demote, colour schemes, styles, convert to text or shapes',
    surface: 'Document → Insert → SmartArt',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model UV editor: seam/smart/cube/cylinder/sphere/lightmap unwrap, island packing, multiple UV maps, glTF UV export',
    surface: '3D Model sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'Port and table-size fields behave like numeric settings: clear safely, Esc undoes, values clamp and format on blur',
    surface: 'Database / Hosts / Document',
  },
  {
    date: '2026-12-27',
    title:
      'Create dialogs suggest a name from context: untitled.ts beside your TypeScript files, a branch name from your commit message, a free table name',
    surface: 'Explorer / Source Control / Database',
  },
  {
    date: '2026-12-27',
    title:
      'Editor cursor style and blinking, breadcrumbs, Explorer files.exclude, compact folders, drag-and-drop move with confirm, git decorations toggle',
    surface: 'Settings → Editor / Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Repository speaks Czech and Slovak: panel navigation, repository list, repo tabs and comments follow the app language',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Preview tab labels are themeable: font style, weight, colour and opacity vars (set font style normal to remove the italic slant)',
    surface: 'Settings → Theme',
  },
  {
    date: '2026-12-27',
    title:
      'Codespaces and Copilot in Repository account settings: create/start/stop codespaces, manage their secrets, assign Copilot seats',
    surface: 'Repository → Account settings',
  },
  {
    date: '2026-12-27',
    title:
      'Dock recents section with separator placement, and taskbar labels never/always/when-full',
    surface: 'Settings → Layout',
  },
  {
    date: '2026-12-27',
    title:
      'PCB zones: solid or hatched pours with thermal relief, island removal, keepout rule areas and a zone manager — refill computes real copper fill',
    surface: 'PCB → Zones & keepouts',
  },
  {
    date: '2026-12-27',
    title:
      'Icon packs: import a Dockflow pack or a VS Code file/product icon theme with its SVGs, export your current icons',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'Edit keybindings as keybindings.json: VS Code format with validation, removal entries and when clauses, import/export included',
    surface: 'Settings → Keybindings',
  },
  {
    date: '2026-12-27',
    title:
      'Keybindings can carry when clauses: the same key means different things in the editor, terminal or sidebar, edited in Settings with live validation',
    surface: 'Settings → Keybindings',
  },
  {
    date: '2026-12-27',
    title:
      'Numeric settings: type 2s or 1,5, clear the field safely, Esc undoes, values clamp and format on blur',
    surface: 'Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Vector drawing finished: intersection and tangent guides, snap in every tool, pencil pressure width, exact stroke preview, Free Transform (E)',
    surface: 'Vector',
  },
  {
    date: '2026-12-27',
    title:
      'Window title element: place the title text in any bar, centred or left, with its own font vars',
    surface: 'Edit shell layout',
  },
  {
    date: '2026-12-27',
    title:
      'Connect GitHub Enterprise: set your server hostname in the connect dialog and everything follows it',
    surface: 'Account → Connect GitHub',
  },
  {
    date: '2026-12-27',
    title:
      'Connection, create-table and SSH host forms explain what is missing instead of a dead button',
    surface: 'Database / Hosts',
  },
  {
    date: '2026-12-27',
    title:
      'Failed sign-in explains itself: error summary, required markers, focus lands on the first problem',
    surface: 'Sign in',
  },
  {
    date: '2026-12-27',
    title:
      'Fields ask for the right keyboard: email, URL, search and numbers, no autocapitalised passwords or tokens',
    surface: 'Everywhere',
  },
  {
    date: '2026-12-27',
    title:
      'Music accessibility: keyboard lists, screen-reader announcements, voice commands, podcast captions, colour-blind palettes',
    surface: 'Music → Accessibility',
  },
  {
    date: '2026-12-27',
    title:
      'Revert or cherry-pick any commit from Repository: branch and pull request created for you, conflicts explained',
    surface: 'Repository → Commits',
  },
  {
    date: '2026-12-27',
    title:
      'Geometry probe in layout edit mode: every spacing junction measured live against the token',
    surface: 'Edit shell layout',
  },
  {
    date: '2026-12-27',
    title: 'Send key setting: make Enter add a line and Cmd/Ctrl+Enter send in agent',
    surface: 'Settings → Agent',
  },
];
