export type WhatsNewTarget =
  | { kind: 'panel'; panelId: string }
  | { kind: 'settings'; sectionId: string; fieldKey: string }
  | { kind: 'help'; section: string };

export interface WhatsNewEntry {
  date: string;
  title: string;
  surface: string;
  /** Deep link to the changed surface (UX phase 18); absent = no openable home. */
  target?: WhatsNewTarget;
}

/** Newest first. Each entry names the surface it changed (§16 P1). */
export const WHATS_NEW: WhatsNewEntry[] = [
  {
    date: '2026-12-28',
    title:
      '3D Model Performance: scene statistics with instancing draw-call analysis, frame-budget estimate, simplify/streaming/LOD plans, dependency-graph tagging, undo memory budget, simulation/render/bake job queue, texture cache and deterministic scene hash',
    surface: '3D Model sidebar → Performance & large scenes',
      'Image Filters verification: blur/distort/noise/pixelate/render/sharpen/stylize/gallery catalogue with server probes, smart-filter stack and fade, availability matrix and composite preview',
    surface: 'Image panel',
      'PCB canvas navigation: zoom stays anchored under your cursor, drag to box-select (left-to-right contained, right-to-left intersecting), click repeatedly to cycle overlapping pads/footprints/tracks, PageUp/PageDown switch copper layers, Shift+PageUp swaps the routing layer pair, M flips the board view for bottom-side work, and the ratsnest/zone-fill/footprint-text toggles now change the canvas',
    surface: 'PCB → Board canvas',
    target: { kind: 'panel', panelId: 'kicad' },
      'Image export extras: export a colour lookup table (.cube/.3dl) baked from your adjustment layers, package a document with its linked assets and a fonts report, and export work paths to Illustrator (.ai/.eps)',
    surface: 'Image → Package, LUT & paths',
    target: { kind: 'panel', panelId: 'image' },
  },
  {
    date: '2026-12-28',
    title:
      'Remote host-shell: add any SSH server with agent, identity-file, Keychain SSH-key or Keychain password login, then open a shell on that host',
    surface: 'Remote',
    target: { kind: 'panel', panelId: 'remote' },
  },
  {
    date: '2026-12-28',
    title:
      'Vector print & prepress depth: media presets with 9-point placement and imageable/full tiling, screening table with emulsion/polarity and convert-spot-to-process, overprint black and flattener decision honoured in print PDF, summary warnings for missing/modified/low-ppi links, save/load/export/import print presets, flattener preview regions, Attributes overprint/knockout/URL for the selection, and a real font + link package report',
    surface: 'Vector → Prepress',
  },
  { date: '2026-12-28', title: 'Vector web export completed: canvas Slice tool (Shift+K) with per-slice URL/alt/background options, Save for Web colour-table editor with locks, clickable PDF hyperlink annotations, and batch export with live progress and cancel', surface: 'Vector → Export', target: { kind: 'panel', panelId: 'illustrator' } },
      'Video subtitle provider: add your own OpenSubtitles API key and account in the Subtitles section — stored server-side on your account, never shown again; search/download state plainly when unconfigured',
    surface: 'Video sidebar → Subtitles',
    target: { kind: 'panel', panelId: 'video' },
  },
  { date: '2026-12-28', title: 'Sheet View: Normal / Page Break Preview / Page Layout modes, Custom Views with print and hidden-row/filter capture, Sheet Views, Show toggles, per-sheet zoom with slider, presets, Zoom to Selection and Ctrl+wheel, Freeze and Split panes, New Window with Arrange All and Side by Side, navigation pane and selection summary', surface: 'Sheet → View', target: { kind: 'panel', panelId: 'sheet' } },
  { date: '2026-12-28', title: 'Sheet Review: threaded comments with @mentions, reply, resolve and previous/next navigation, legacy notes with convert-to-comment, Workbook Statistics, and Check Accessibility with chart alt text and reading order', surface: 'Sheet → Review', target: { kind: 'panel', panelId: 'sheet' } },
  { date: '2026-12-28', title: 'Sheet Forecast: Create Forecast Sheet with seasonality detection, confidence interval, missing-point fill and duplicate aggregation, live FORECAST.ETS / CONFINT / SEASONALITY / STAT formulas, and a line or column chart preview', surface: 'Sheet → Forecast', target: { kind: 'panel', panelId: 'sheet' } },
  { date: '2026-12-28', title: 'Sheet What-If Analysis: Goal Seek, one/two-variable Data Tables with real TABLE formulas, Scenario Manager with summary report, Consolidate by labels with links, and Flash Fill that reports unmatched rows instead of guessing', surface: 'Sheet → What-If Analysis', target: { kind: 'panel', panelId: 'sheet' } },
  { date: '2026-12-28', title: 'Sheet Calculation: Automatic / Automatic Except Data Tables / Manual options, Calculate Now, Calculate Sheet and force full recalc, iterative calculation for circular references, volatile and dirty-cell tracking, dependency ordering, precision as displayed, 1904 date system and external-link update policy — round-tripping through xlsx calcPr', surface: 'Sheet → Calculation', target: { kind: 'panel', panelId: 'sheet' } },
  { date: '2026-12-28', title: 'Sheet Formula Auditing: trace precedents and dependents across sheets and defined names, error checking with circular-reference and inconsistent-formula detection, evaluate-formula steps, a persistent Watch Window and Show Formulas toggle', surface: 'Sheet → Formula Auditing', target: { kind: 'panel', panelId: 'sheet' } },
  {
    date: '2026-12-28',
    title:
      'Sheet Formula Auditing: trace precedents and dependents across sheets and defined names, error checking with circular-reference and inconsistent-formula detection, evaluate-formula steps, a persistent Watch Window and Show Formulas toggle',
    surface: 'Sheet → Formula Auditing',
    target: { kind: 'panel', panelId: 'sheet' },
  },
  {
    date: '2026-12-28',
    title:
      'Git blame annotation now uses the exact VS Code setting git.blame.editorDecoration.enabled and speaks your language: relative age and the uncommitted label in English, Czech and Slovak',
    surface: 'Editor / Source Control',
      'Document keyboard shortcuts: full Word shortcut catalogue (file, editing, formatting, paragraph, styles, navigation, selection, insert, fields, tables, outline, review, view, ribbon, symbols) with a Customize Keyboard bar — search, capture-to-assign, remove, reset, conflict resolution, per-template assignments, Windows/macOS labels, ribbon keytips and print key assignments',
    surface: 'Document → View → Keyboard shortcuts',
  },
  {
    date: '2026-12-28',
    title:
      'Sheet Formula Auditing: trace precedents and dependents across sheets and defined names, error checking with circular-reference and inconsistent-formula detection, evaluate-formula steps, a persistent Watch Window and Show Formulas toggle',
    surface: 'Sheet → Formula Auditing',
    target: { kind: 'panel', panelId: 'sheet' },
  },
  {
    date: '2026-12-28',
    title:
      'Git blame annotation now uses the exact VS Code setting git.blame.editorDecoration.enabled and speaks your language: relative age and the uncommitted label in English, Czech and Slovak',
    surface: 'Editor / Source Control',
  },
  {
    date: '2026-12-28',
    title:
      'Document keyboard shortcuts: full Word shortcut catalogue (file, editing, formatting, paragraph, styles, navigation, selection, insert, fields, tables, outline, review, view, ribbon, symbols) with a Customize Keyboard bar — search, capture-to-assign, remove, reset, conflict resolution, per-template assignments, Windows/macOS labels, ribbon keytips and print key assignments',
    surface: 'Document → View → Keyboard shortcuts',
      'Remote host-shell: add any SSH server with agent, identity-file, Keychain SSH-key or Keychain password login, then open a shell on that host',
    surface: 'Remote',
    target: { kind: 'panel', panelId: 'remote' },
  },
  {
    date: '2026-12-28',
    title:
      'Landing is parallel: bun run land --batches 8 pre-merges stack tips into size-balanced batch branches at once (union-resolved), then lands each batch through one PR',
    surface: 'Repository → landing (scripts/land-all.ts)',
  },
  {
    date: '2026-12-28',
    title:
      'PCB schematic clipboard: copy, cut and paste selections at the cursor across sheets and projects, paste special keeps or re-annotates references, and dragging a selection stretches its wires instead of breaking them',
    surface: 'PCB',
  },
  {
    date: '2026-12-28',
    title:
      '3D Model Input: Blender and industry-compatible keymap presets, searchable/rebindable bindings with conflict warnings, input preferences, numeric expressions with units, and colour palette fields',
    surface: '3D Model sidebar → Keyboard & input',
  },
  {
    date: '2026-12-28',
    title:
      'CAD history depth: drag timeline features with dependency checks, edit feature inputs, preview delete healing, re-pick lost references, per-component timelines, capture positions, direct-to-parametric conversion and linked spreadsheet parameters',
    surface: 'CAD',
  },
  {
    date: '2026-12-28',
    title:
      'Document printing: print preview with page navigation, zoom and margins ruler, printer picker with properties, copies and collate, page ranges including section ranges (p1s2), print-what listings (properties, tracked changes, styles, AutoText, key assignments), duplex, orientation and paper overrides, pages per sheet, scale to paper, markup/hidden/background options, field and linked-data update, paper sources, booklet imposition',
    surface: 'Document → Print',
  },
  {
    date: '2026-12-28',
    title:
      'Sheet gains workbook Themes: a 24-theme gallery with swatch previews that recolours and refonts the whole workbook, custom theme colours (all 12 slots), heading/body theme fonts, Office/Subtle/Moderate/Intense theme effects, saved custom themes, and saving or browsing .thmx theme files — round-tripping through xlsx',
    surface: 'Sheet sidebar → Themes',
  },
  {
    date: '2026-12-28',
    title:
      'Image gains History, undo & snapshots verification: labelled state list with click-to-revert jump, undo/redo toggle versus step backward/forward, states cap, non-linear history branch, visibility-undoable toggle, snapshot kinds with restore, history and art-history brush sources, purge and edit log — with a server-rendered state-timeline preview',
    surface: 'Image',
  },
  {
    date: '2026-12-28',
    title:
      'Slide Show: Set Up Slide Show (speaker/individual/kiosk, loop, range or custom show, manual or timings advance, presenter view, captions), custom shows create/copy/remove/show, hide slide, rehearse timings with keep/discard, presenter view with next slide, notes and timer, pen/highlighter/laser/eraser with ink keep-or-discard, black/white screen, pause, type-a-number jump, wheel and swipe navigation',
    surface: 'Slide',
  },
  {
    date: '2026-12-28',
    title:
      'Document accessibility: checker with errors, warnings, tips and fix guidance (alt text, table headers, heading order, contrast, link text, floating objects), alt-text editor with generated descriptions for pictures, shapes, charts, SmartArt, tables, ink, video and 3D models, heading-structure navigation, reading order, document title and language, high contrast, Read Aloud',
    surface: 'Document → Review → Accessibility',
  },
  {
    date: '2026-12-28',
    title:
      'Slide Animations: the full Entrance, Emphasis, Exit and Motion Path catalogue with tiers and search, multiple effects per object, an Animation Pane grouped by click sequence with numbered tags on objects, timing and effect options, triggers, Animation Painter, motion-path point editing, preview, and present-mode click-step playback — animations round-trip through .pptx',
    surface: 'Slide',
  },
  {
    date: '2026-12-28',
    title:
      'Document equations: structure palette (fractions, scripts, radicals, integrals, matrices), math symbol galleries, Math AutoCorrect, professional/linear formats, justification and numbering, save-to-gallery, normal-text conversion, OMML/MathML and LaTeX interchange, chemical/physics notation',
    surface: 'Document → Insert → Equation',
  },
  {
    date: '2026-12-28',
    title:
      'Video gains Audio codecs & tracks: every audio codec family with direct-vs-transcode route, mono-to-7.1 downmix, language-preference track choice, video-only audio disable, and honest Atmos/DTS:X and passthrough status',
    surface: 'Video sidebar → Audio codecs & tracks',
  },
  {
    date: '2026-12-28',
    title:
      'Video gains Chapters: named chapter menu with navigation and dedicated hotkeys, manual skip markers, combined scene index with thumbnail schedule, and MKV edition selection with ordered-chapter timelines',
    surface: 'Video sidebar → Chapters, bookmarks & editions',
  },
  {
    date: '2026-12-28',
    title:
      'Video gains Codecs: every video codec family with direct-vs-transcode route, Hi10P and 10/12-bit handling, HDR10/HLG/Dolby Vision status, anamorphic/rotation/3D geometry, and honest RealVideo/Lagarith/Flash status',
    surface: 'Video sidebar → Video codecs',
  },
  {
    date: '2026-12-28',
    title:
      'Video gains Containers & formats: every container family with its playback route, ffprobe sniffing that wins over file extension, moov-at-end and broken-AVI repair plans, and honest SWF/Smooth Streaming/torrent status',
    surface: 'Video sidebar → Containers & formats',
  },
  {
    date: '2026-12-28',
    title:
      'Image gains Retouching & repair verification: spot healing proximity/texture/content-aware scoring, healing diffusion, patch adaptation, content-aware move and fill candidates, clone stamp transforms and sample modes, red eye, blur/sharpen/smudge, dodge/burn with protect tones, sponge, dust and despeckle — with a server-rendered synthetic-scene preview',
    surface: 'Image',
  },
  {
    date: '2026-12-28',
    title:
      'Image gains Adjustments & tone verification: brightness/contrast, levels and monotone curves with auto and eyedroppers, HDR exposure, hue/saturation ranges with colourize and vibrance, colour balance, black & white and photo filter, channel mixer and selective colour, shadows/highlights and HDR toning, match/replace colour and apply image — with a server-rendered split test-chart preview',
    surface: 'Image',
  },
  {
    date: '2026-12-28',
    title:
      'Pull requests now merge only when up to date with their base branch, and branches update themselves: pushes to dev/main auto-update open PRs, with /update-branch and /rebase commands for on-demand fixes',
    surface: 'Repository',
  },
  {
    date: '2026-12-28',
    title:
      'CAD form sculpting: T-spline form bodies from box/cylinder/sphere/torus/quadball/plane/pipe control nets, edit faces, edges or vertices with soft falloff, insert edge/point, subdivide, bridge, fill hole, crease, weld, mirror and circular symmetry, thicken, and finish-form conversion to solid or surface',
    surface: 'CAD',
  },
  {
    date: '2026-12-28',
    title:
      'CAD form sculpting: T-spline form bodies from box/cylinder/sphere/torus/quadball/plane/pipe control nets, edit with soft falloff, insert edge/point, subdivide, bridge, fill hole, crease, weld, mirror and circular symmetry, thicken, and finish-form conversion to solid or surface',
    surface: 'CAD',
  },
  {
    date: '2026-12-28',
    title:
      'CAD surface modelling completed: sweep a profile along a path with guide rails, patch through guide points, ruled surfaces, trim, extend and split sheets, fillet or chamfer between sheets, and read G0/G1/G2 continuity with zebra analysis',
    surface: 'CAD',
  },
  {
    date: '2026-12-28',
    title:
      'Document and Code are one app: the Document panel now switches between rich document and code buffer from the titlebar, code files still open as their own tabs, and saved Code tabs/pins migrate to Document automatically',
    surface: 'Document app',
    target: { kind: 'panel', panelId: 'document' },
  },
  {
    date: '2026-12-28',
    title:
      'Document content controls: insert rich/plain text, picture, combo box, drop-down, date picker, checkbox, repeating section, building-block gallery and group controls, edit their properties, toggle design mode, and bind them in the XML mapping pane (Insert → Content controls)',
    surface: 'Document → Insert',
  },
  {
    date: '2026-12-28',
    title:
      'Slide Record: narration studio with teleprompter, ink, captions, cameo and video export',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-28',
    title:
      'Document content controls: insert rich/plain text, picture, combo box, drop-down, date picker, checkbox, repeating section, building-block gallery and group controls, edit their properties, toggle design mode, and bind them in the XML mapping pane (Insert → Content controls)',
    surface: 'Document → Insert',
  },
  {
    date: '2026-12-27',
    title:
      'One shell sidebar: the pinned activity rail and the secondary tab area are now sections/states of the single sidebar — one position, width and visibility in Settings and profile layers, no duplicate sidebars or account controls',
    surface: 'Sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'Release pipeline: version is now the commit count and never resets, with downloadable client and server builds for macOS, Windows and Linux (x64 and arm64), checksums and release notes for every release',
    surface: 'Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Video gains Playback & timeline: stop keep/clear position, loop and shuffle modes, master volume, OSD position/duration, renderer status, live-DVR readout and timeline bookmarks',
    surface: 'Video sidebar → Playback & timeline',
  },
  {
    date: '2026-12-27',
    title:
      'Image gains Painting & brush verification: tip profile with hardness/roundness/wet edges, dab spacing, seeded shape and colour dynamics, scattering, texture and dual brush, transfer build-up, pulled-string smoothing, ten symmetry modes, mixer brush reservoir and gradient/pattern maths — with a server-rendered symmetry stroke preview',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'Icon sizes are consistent everywhere: small, base and large are the only three shared sizes, adjustable in the theme editor and by profile',
    surface: 'Settings → Appearance',
  },
  {
    date: '2026-12-27',
    title:
      'Styling guardrail completed: the no-profile-special-cases gate now also catches switch/case and profile lookup tables for every built-in profile including Windows XP, and the styling checklist counts only genuinely open work (239 done, 7 open)',
    surface: 'Settings → Profiles / Styling / Settings → Appearance',
    surface: 'Settings → Profiles',
    surface: 'Styling',
  },
  {
    date: '2026-12-27',
    title:
      'Dockflow configuration is YAML now: profile folders, the settings schema and project baselines are readable .yaml files, profile export/import uses YAML (older JSON profile folders still import), and only tool-mandated files like package.json stay JSON',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'Database hardening: every per-account table is indexed for owner lookups and recent-first lists, the connection pool is bounded with query timeouts, and a database audit gate keeps new tables owner-scoped and indexed',
    surface: 'Database',
  },
  {
    date: '2026-12-27',
    title:
      'CAD draft and modify completed: draft about a parting plane with pull direction and split-face both-ways draft, boolean combine with keep-tool, point-to-point move/copy, and face/centre alignment',
    surface: 'CAD',
  },
  {
    date: '2026-12-27',
    title:
      'Profiles are now resource packs in .data/resourcepacks: each pack holds languages, layouts, profiles, file and UI icons, and themes, with files named per pack and room for multiple options in each; your own profile files mirror to .data/user-profiles',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'Layout edit mode redesigned: the sidebar always shows for editing (even when hidden, collapsed or in zen mode), every region lists its elements for selection and dragging, the tab bar can be clicked and dragged to any edge, chevrons are placeable elements, and generated forms expose every setting and theme variable',
    surface: 'Edit layout',
  },
  {
    date: '2026-12-27',
    title:
      'Right-click menus: Cut, Copy, Paste, Select all and Clipboard history now sit at the root of every menu in every profile, never in a Clipboard submenu; the Windows, macOS and VS Code looks replicate their native context menus (Explorer/Finder/VS Code file, tab and text menus) with Dockflow shell submenus out of the way',
    surface: 'Shell',
  },
  {
    date: '2026-12-27',
    title:
      'Right-click menus now match what you clicked: sidebar, shell chrome and layout editing no longer show the active panel’s tools (e.g. Diagram export)',
    surface: 'Context menu',
  },
  {
    date: '2026-12-27',
    title:
      'Explorer sidebar: the stacked tree section now shows the workspace name instead of a second Explorer header, symlinked files and folders (PLAN.md, docs) carry a link marker, and the account stack is separated from the tree',
    surface: 'Explorer',
  },
  {
    date: '2026-12-27',
    title:
      'Window controls and tooltips polished: traffic-light discs get an inset border, press feedback and a focus ring, and tooltips gain a proper shadow, border and shortcut chip — every colour and dimension is adjustable in the theme editor',
    surface: 'Shell',
  },
  {
    date: '2026-12-27',
    title:
      'Layout sync recovers silently when the stored layout changed elsewhere (another tab or device): the save re-reads the current revision and retries instead of reporting a conflict, and the static icon pack no longer leaks animation props into the page',
    surface: 'Shell',
  },
  {
    date: '2026-12-27',
    title:
      'Windows XP profile: Luna blue gradient taskbar and title bars, green labelled Start button, beige surfaces, Tahoma type, red close button, taskbar labels always on and sound cues enabled — pick it in Settings or the welcome look picker',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'Video gains And more: multi-view grid with audio focus, theatre mode with queue rail, per-profile defaults, HDR readout and phone-remote pairing code',
    surface: 'Video sidebar → And more',
  },
  {
    date: '2026-12-27',
    title:
      'Image gains Type & shape verification: point/paragraph wrap with overflow, character metrics, justified paragraph layout, hyphenation, type on a path, warp text, live shape outlines with per-corner radii and arrowheads, path operations, frame fit and copy-as-SVG/CSS — with a server-rendered shape + warped-text preview',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'CAD patterns and mirror completed: mirror about a face or arbitrary plane, rectangular patterns by extent or spacing in two directions, patterns along a path with tangent or fixed orientation, feature/body/component targets, optimised/identical/adjust compute types, and nested patterns',
    surface: 'CAD',
  },
  {
    date: '2026-12-27',
    title:
      'Image gains Transform & warp: affine compose/invert with reference-point anchors, numeric W/H/angle/skew fields, nearest/bilinear/bicubic resampling, perspective quad, ten warp presets, puppet pins and seam-carving content-aware scale — with a live warp preview processed server-side',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'Setup and the panel menu redesigned: the setup card gets step icon chips, a highlighted next step and a proper progress header, and the Explorer / Source Control list gets compact rows with an active indicator and count pills — every dimension and colour is a theme variable (Setup and Panel menu groups in the theme editor)',
    surface: 'Setup / Sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'Chat assistant is now for anyone: the pinned conversation bridges to your own assistant agent, with a per-install display name (DOCKFLOW_ASSISTANT_NAME) instead of a hardcoded one',
    surface: 'Chat',
  },
  {
    date: '2026-12-27',
    title:
      'Document Lists: multilevel gallery (legal 01.01.01, headings-linked, outline, bullets), promote/demote level and resume numbering in the numbered-list menu',
    surface: 'Document → Numbered list',
  },
  {
    date: '2026-12-27',
    title:
      'Login polish: sign-up asks you to confirm your password and rates it with zxcvbn as you type; two-factor authentication with an authenticator app and backup codes is in the account menu',
    surface: 'Sign in',
  },
  {
    date: '2026-12-27',
    title:
      'Document Tables: style gallery with header/total/banded/first/last-column options, alignment and repeat-header controls, merge and split cells, multi-key sort, distribute columns, and Word table formulas (SUM(ABOVE), ranges, IF, bookmarks, number formats) in the table bar',
    surface: 'Document → Table',
  },
  {
    date: '2026-12-27',
    title:
      'The canonical todo list moved to .agents/TODO.md, with plan.md at the repo root symlinking to it',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Shortcuts are proper key chips everywhere — menus, the account/Settings menu, command palette, tooltips and the shortcut sheet render each key as its own chip, restylable through the Kbd theme variables',
    surface: 'Menus',
  },
  {
    date: '2026-12-27',
    title:
      "The Dockflow look now uses the same floating-window setup as the macOS and Windows looks: rounded floating windows, window controls and title in the titlebar, minimise into the dock icon, and a translucent material — with Dockflow's own custom controls and liquid-glass finish",
    surface: 'Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'Welcome "Pick a look" cards now apply the profile look instantly — the picker preloads the profile layers before activating, and the macOS colour layer loads again',
    surface: 'Welcome',
  },
  {
    date: '2026-12-27',
    title:
      'Compact shell scale: sidebar and account rows are tighter with matched 16px icons, the sidebar collapses to its icon rail earlier on narrow windows instead of clipping labels, the welcome surface is denser, and the status bar sheds informational items before crowding',
    surface: 'Shell',
  },
  {
    date: '2026-12-27',
    title:
      'Comments can now be hidden with a reason — spam, abuse, off-topic, outdated, duplicate or resolved — across issues, pull requests, inline review comments and discussions; hidden comments collapse with a peek toggle and can be unhidden',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Drawing: a searchable shape gallery (lines, rectangles, basic shapes, block arrows, equation, flowchart, stars and banners, callouts) with recently used shapes, Quick Styles, gradient/picture/texture fill, outline dashes and arrowheads, shape effects, align/distribute/group, and a selection pane — Shift-click to select several shapes',
    surface: 'Slide',
  },
  {
    date: '2026-12-27',
    title:
      'CAD fillets can now vary along an edge (end radius or stations), size by chord length, round a whole face rim or full-round both rims, and taper into corners with setback; chamfers take two distances or distance + angle with flip, and both follow tangent edge chains',
    surface: 'CAD',
  },
  {
    date: '2026-12-27',
    title:
      'Vector core engine: scene-graph audit with stable-id checks, spatial index and viewport virtualisation for large documents, zoom-aware hit testing, drag-coalesced named undo, co-editing conflict model, deterministic export hash and a 16ms frame-budget estimate',
    surface: 'Vector → File',
  },
  {
    date: '2026-12-27',
    title:
      'Vector formats: full read/write status matrix for 22 formats (legacy DWG/EMF/FXG honestly status-only pending decoder decisions), content-based format detection, SVG construct audit, round-trip fidelity diff with score, deterministic document hash, categorised import reports, clipboard and placed-file matrices',
    surface: 'Vector → File',
  },
  {
    date: '2026-12-27',
    title:
      'Vector language depth: tool/effect/blend/harmony names in English/Czech/Slovak, decimal-comma number and measurement formatting with both-separator parsing, smart quotes (EN “ ” / CS/SK „ “), spelling and hyphenation checks, locale sorting, QWERTZ shortcut display and PDF/SVG language metadata',
    surface: 'Vector → Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Sidebar account rows (Settings, Language, Edit shell layout, Sign in) are compact again: smaller rows and type, muted icons, tighter spacing, and the current language sits at the right edge',
    surface: 'Sidebar',
  },
  {
    date: '2026-12-27',
    title:
      'Vector accessibility: keyboard tab order through objects in layer order, accessibility tree, screen-reader announcements in English/Czech/Slovak, alt-text audit, high-contrast and colour-vision guide presets, keyboard anchor editing',
    surface: 'Vector → Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Autonomy: failure recovery decides retry-the-step vs dead-letter — transient failures back off, code failures need a changed approach, permanent failures fail fast with a reason',
    surface: 'Autonomy',
  },
  {
    date: '2026-12-27',
    title:
      'Video gains Access modules: every protocol with honest ready/partial/host status, an address classifier that hides credentials, and human error messages with Retry and Edit URL actions',
    surface: 'Video sidebar → Access modules',
  },
  {
    date: '2026-12-27',
    title:
      'Image gains Layers & compositing: all 27 blend modes verified, opacity vs fill, clipping chains, groups pass-through vs isolated, adjustment scoping, blend-if and knockout — with a live layer-stack report and blend preview processed server-side',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'Versioning is now commit-count based and never resets: Dockflow 0.1.<total commits>, incrementing by one per commit, shown in Settings and the title/status bar (Commit-count versioning)',
    surface: 'Settings',
    target: { kind: 'settings', sectionId: 'layout', fieldKey: 'general.appVersionFormat' },
  },
  {
    date: '2026-12-27',
    title:
      'The app version now shows in Settings and as a shell element — Dockflow title bar and VS Code status bar by default, movable/removable in shell layout edit mode, format in Settings (App version display)',
    surface: 'Settings',
    target: { kind: 'settings', sectionId: 'layout', fieldKey: 'general.appVersionFormat' },
  },
  {
    date: '2026-12-27',
    title:
      'Merge-artefact gate: verification now catches unresolved conflict markers, fused whats-new entries and duplicate or invalid JSON left behind by parallel merges — and repaired the macOS profile colour file it caught',
    surface: 'Verification',
  },
  {
    date: '2026-12-27',
    title:
      'Comments can now be hidden with a reason — spam, abuse, off-topic, outdated, duplicate or resolved — across issues, pull requests, inline review comments and discussions; hidden comments collapse with a peek toggle and can be unhidden',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Image gains Selection & masking: selection algebra, feather/expand/smooth, refine edge with smart radius, contrast and shift edge over your actual selection, colour and focus range readouts, channel calculations and marching-ants contour — all processed server-side',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'The location selector now shows the actual selection icon (current panel, file or workspace) on the right of its label; Settings → Layout → Location selector icon position moves it back to the left',
    surface: 'Location selector',
    target: {
      kind: 'settings',
      sectionId: 'layout',
      fieldKey: 'general.locationSwitcherIconPosition',
    },
  },
  {
    date: '2026-12-27',
    title:
      'Merge-conflict forecast for parallel agent work: every unmerged branch is rated clean/low/medium/high against main before integration, with pairwise branch collisions and a cleanest-first landing order',
    surface: 'Autonomy tooling (scripts/merge-forecast.ts)',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains Page Setup & Scale to Fit: orientation, paper size, margin presets and custom margins, fit-to-pages or scale %, print area and repeating print titles, manual row/column page breaks, headers and footers with page/date/file codes and different first or odd/even pages, print gridlines/headings, black-and-white and draft options, and copying the setup to every sheet — all round-tripping through xlsx',
    surface: 'Sheet sidebar → Page setup',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains Insert Links & Symbols: hyperlink cells to web pages, files, e-mail addresses with a subject, places in the workbook or a new document, follow them from the sidebar, auto-detect URL and e-mail cells, and insert symbols or emoji from a searchable catalogue with recently used',
    surface: 'Sheet sidebar → Links & symbols',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains Data Outline & Subtotals: group and ungroup rows or columns into outline levels, collapse detail or show to a level, auto-outline from summary formulas, and insert subtotal rows at each change in a column with a grand total — SUBTOTAL now ignores hidden and nested subtotal rows like Excel',
    surface: 'Sheet sidebar → Outline & subtotals',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Workspaces: switch between 15 Blender workspaces, split/join/swap editor areas, set preferences and themes, use quick favourites, pie menus and fuzzy operator search',
    surface: '3D Model sidebar → Workspaces',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Scripting: write and run bpy-style scripts in a sandboxed server interpreter, register operators and panels, use the console with autocomplete, manage add-ons and extensions, insert operator/panel/add-on templates',
    surface: '3D Model sidebar → Scripting',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Motion Tracking: add tracks and markers, fit translation/affine/perspective motion, read camera-solve error, stabilize against an anchor frame, build feathered spline masks with coverage readout, export tracking as JSON/USD',
    surface: '3D Model sidebar → Motion Tracking',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Video Sequencer: build a timeline with movie, image, sound, scene, text, colour and effect strips across channels, split, slip, slide, duplicate and mute strips, add crossfades, glow effects and markers, scrub the frame to see active strips, mean colour, audio mix and scopes',
    surface: '3D Model sidebar → Video Sequencer',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Rendering & Compositor: choose Eevee, Cycles or Workbench, set resolution, format and AgX/Filmic colour management, toggle render passes per view layer, build a compositor node graph with live mean-colour evaluation, queue render jobs and store render slots',
    surface: '3D Model sidebar → Rendering & Compositor',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Grease Pencil: add a blank, stroke, monkey or scene line-art grease pencil, draw on the pad with pencil, pen, ink, marker, airbrush, chalk, fill and eraser brushes, organise layers and materials, insert and duplicate keyframes with onion skinning, stack mirror, array and other modifiers plus shader effects, and export SVG',
    surface: '3D Model sidebar → Grease Pencil',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Rigging & Armature: add an armature, extrude/subdivide/duplicate/dissolve bones, organise bone collections, pose with a pose library and blend, symmetrize and auto-name L/R, add IK and other bone constraints, and skin a mesh with automatic, envelope or empty weights plus weight tools',
    surface: '3D Model sidebar → Rigging & Armature',
  },
  {
    date: '2026-12-27',
    title:
      'Inline pull request review comments can now be reacted to, and your own review comments can be edited or deleted in place',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Document Fields: the full Word field system — field dialog with categories and every field type, instruction editor with live preview, date/time, page and section numbers, references, sequences, conditionals, formulas, mail-merge fields, document properties and user information, numeric/date/general format switches, update all (F9), field codes (Alt+F9), shading options, lock/unlock/unlink, and previous/next field navigation',
    surface: 'Document → Insert → Field',
  },
  {
    date: '2026-12-27',
    title:
      'Image gains Colour management & ICC: binary ICC profiles for sRGB, Adobe RGB, ProPhoto and Display P3 embedded into JPEG/PNG exports, assign-vs-convert policy, proof presets and gamut checks — all processed server-side',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'Document View: print/read/web/outline/draft/focus/immersive modes with page dark mode, rulers and gridlines with snap settings, navigation pane (headings, pages, results with search), outline promote/demote/move/collapse, zoom fit modes with Ctrl+wheel and pinch, split view, immersive column/colour/line-focus/spacing/syllables/parts-of-speech options, a customisable status strip with view buttons and zoom, and a browse-object selector',
    surface: 'Document → View',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Physics & Simulation: add active or passive rigid bodies, tune mass, shape, friction and bounce or pick a preset, drop in wind, vortex and other force fields, connect bodies with fixed, hinge, spring and motor constraints, scrub the frame to see the deterministic simulation, and bake it',
    surface: '3D Model sidebar → Physics & Simulation',
  },
  {
    date: '2026-12-27',
    title: '3D Animation: timeline, keyframes, actions, NLA, drivers, shape keys and bake',
    surface: '3D Model panel',
  },
  {
    date: '2026-12-27',
    title:
      'Document Review: threaded comments on selections (reply, resolve, like, @mentions, previous/next), track changes with accept/reject and a reviewing pane, markup display modes and filters, document compare, restrict-editing modes, custom proofing dictionaries, thesaurus (Shift+F7) and a full word count',
    surface: 'Document → Review',
  },
  {
    date: '2026-12-27',
    title:
      'Discussion comments and replies can now be upvoted and reacted to, and your own comments can be edited or deleted in place',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'PCB schematic canvas: space/middle-drag pan, wheel and pinch zoom to cursor, dot/line grid with mil/mm spacing, Alt snap override, drawn crosshair cursor, rulers with absolute and relative coordinate readout',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'PCB project home: recent projects with pin/remove/clear/search and missing badges, grouped project tree, templates gallery with board-outline previews and user-template scanning, title-block editor applied to sheet and board',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'PCB navigate & inspect: find footprints, nets and text and jump to them, filter selection by item kind with counts, measure with snap, net/length/clearance inspectors, zoom to fit board or selection, ratsnest/zone-fill/footprint-text toggles',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'PCB project settings: project net classes, board design-rule constraints, text and graphics defaults, field name templates, pinned libraries, simulation model paths and 3D model search paths, imported and exported with the real .kicad_pro project file',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'PCB schematic directives: swap pins within a placed unit, auto-place the remaining units of a package, place net-class directive labels with custom clearance/track/priority rule parameters, see net assignments and conflicts, and SPICE directives listed separately from net directives',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'PCB placement depth: footprint properties with custom fields, DNP and exclude flags, change or update footprints from the library keeping position and nets, edit a board footprint in the footprint editor, lock tracks and graphics, group items to move/rotate/copy as one, footprint-local ratsnest coloured by net class, and courtyard clearance halos',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Podcasts: chapter lists and transcript search with click-to-seek, retention and auto-download plans, episode queue with remaining time, and speech speed, silence-trim and voice-boost controls',
    surface: 'Music → Podcasts',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Lyrics: word-by-word karaoke highlighting from enhanced LRC, embedded-tag and sidecar .lrc lyrics, side-by-side translation, romanisation toggle, lyric snippet sharing and checked tag/sidecar save planning',
    surface: 'Music → Lyrics',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Sources: every library source in one catalogue with your per-source counts, drag-and-drop audio import with classification, and Subsonic/Jellyfin/WebDAV/S3 remote-source configuration validation',
    surface: 'Music → Sources',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Mixes: daily and weekly mixes from your listening, On Repeat, Repeat Rewind, Discover Weekly, Release Radar, Blend with a second taste, decade Time Capsule, focus/workout/chill mood mixes and seed-based Smart Shuffle — play any mix or save it as a playlist',
    surface: 'Music → Mixes',
  },
  {
    date: '2026-12-27',
    title:
      'PCB design-rule settings: full global constraint fields (via, annular ring, silk, text), net class colours with visibility toggles, teardrop settings globally, per net class and per pad/via with a live plan count, tuning profiles with per-layer delay and per-net delay readout, and via protection (tenting, covering, plugging, filling) front/back with per-class overrides',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Document Arrange: position presets and more layout options, wrap text (square, tight, through, top and bottom, behind, in front) with wrap points and distance from text, bring forward/send backward, a Selection pane with z-order and visibility, align and distribute, group/ungroup/regroup, rotate and flip, numeric and relative size, and anchor controls — one shared engine for pictures, shapes, drawings, charts, SmartArt, tables and text boxes, with a floating Layout Options button on selection',
    surface: 'Document → Layout → Arrange',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Playlist pages: folders and pinned playlists, cover collage or custom cover, descriptions, collaborators who can edit, enhance suggestions, playlist radio, trash with recovery and version history',
    surface: 'Music → Playlist pages',
  },
  {
    date: '2026-12-27',
    title:
      'PCB custom design rules: write .kicad_dru rules in Board Setup with syntax highlighting, live error reporting and import/export, test which rules apply to an item pair, and DRC enforces clearance, creepage, track width, via, hole, edge, silk, courtyard, diff-pair, length, skew and zone-connection constraints',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Pages: album, artist, genre and composer pages over your library, album-vs-track artist toggle, filter chips, column chooser, grid density, alphabet scrubber and a playable folders tree',
    surface: 'Music → Pages',
  },
  {
    date: '2026-12-27',
    title:
      'Pull request review threads can now be resolved and unresolved in Repository, suggested changes apply as a commit on the PR branch, and Copilot can be requested as a reviewer',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Catalogue: artist pages with full discography and album tracklists even for music you do not own, provider status (Discogs joins with a token), and a wishlist that flags when a wanted track lands in your library',
    surface: 'Music → Catalogue',
  },
  {
    date: '2026-12-27',
    title:
      'Discussions gained labels, reactions, upvotes and polls: edit labels, react, vote in polls, and close, reopen or delete a discussion from its page',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'GitHub Enterprise links now open inside Repository: pasted or clicked links for your connected Enterprise host route in-app, and copied URLs, permalinks and clone commands use that host instead of github.com',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title: 'Repository: create a Dependabot fix PR from an open alert',
    surface: 'Repository panel',
  },
  {
    date: '2026-12-27',
    title:
      'Video continue watching home row: progress, time left, next-up episode and remove, synced per account across surfaces — plus storage prune policies by cache age or budget with dry-run first',
    surface: 'Video',
  },
  {
    date: '2026-12-27',
    title:
      'Vector preferences in full: all 69 settings across General, Selection, Type, Units, Guides, Smart Guides, UI, Performance, File Handling, Black, Slices, Hyphens and Scratch — searchable, resettable per section, exportable/importable',
    surface: 'Vector → Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Video server pipeline, stated and inspectable: probe cache, direct/remux/transcode decision matrix, segment-cache quota, prioritised job queue, worker caps, conditional Range serving, signed expiring stream URLs and revisioned watch-position sync — with a live decision demo in the sidebar',
    surface: 'Video',
  },
  {
    date: '2026-12-27',
    title:
      'Image gains Metadata & File Info: XMP, EXIF camera/GPS and IPTC records, JPEG/PNG export with embedded metadata under none/copyright/contact/all policies, metadata templates and a provenance manifest — all processed server-side',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'Flaky-test quarantine gate: a test can only be skipped via a registry entry with an owner, a reason and an expiry within 30 days — unregistered, expired or stale skips now fail verification, so quarantined tests cannot be forgotten',
    surface: 'Verification',
  },
  {
    date: '2026-12-27',
    title:
      "Evidence bundles for slice review: one command prints a branch's risk tier, diff by area and same-change checks (tests, docs, no profile special-cases, no secrets), blocking merge on missing evidence",
    surface: 'Autonomy tooling',
  },
  {
    date: '2026-12-27',
    title:
      'The todo list is now one table with a shared P0–P3 priority rating, Active yes/no, the branch carrying each item, and its plan/parity artefacts',
    surface: 'TODO',
  },
  {
    date: '2026-12-27',
    title:
      'Three new tiling layouts: BSP (balanced splits), Centre main (main window centred with side stacks) and Main + bottom stack — pick them in the window overview or cycle layouts as usual',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Floating window stacking: raise/lower a window (mod+alt+PageUp/PageDown) or bring it to front / send it to back (add Shift) — stacking order now persists, and always-on-top windows stay in their own band above the rest',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Move/resize window modes: mod+alt+shift+m / +r, then arrows or hjkl nudge the window (Shift for coarse steps, Tab switches move/resize, Enter exits) — tiled windows swap, floating windows move',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Window focus modes: pick click-to-focus, focus-follows-mouse or strict focus in the window overview (hover-focused floating windows autoraise after a short delay), and walk back/forward through your focus history with mod+alt+, / .',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Display zones: split the viewport into virtual monitors (halves, thirds, quadrants, main + side) from the window overview, snap windows to a zone, and move them between zones with mod+alt+shift+[ / ] keeping their relative position and size',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Layout presets: save the current window arrangement from the window overview (or the command palette), then re-apply, rename or delete it any time — each preset card shows a mini-map of the saved layout',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Theme editor catalogue cleaned up: duplicate and legacy-alias variables removed, so each variable appears once with the default the app actually uses',
    surface: 'Settings → Appearance',
  },
  {
    date: '2026-12-27',
    title:
      'Scratchpad windows: send any window away with Alt+Shift+S and summon it back centred over any workspace with Alt+` — repeated toggles cycle through everything in the scratchpad',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains Clipboard & fill in its sidebar: copy, cut and paste ranges with Paste Special modes (values, formats, number formats, except borders, link), add/subtract/multiply/divide operations, skip blanks, transpose, format painter, fill in four directions, series fill, and AutoSum with smart range detection — all computed server-side',
    surface: 'Sheet',
  },
  {
    date: '2026-12-27',
    title:
      'Sticky windows follow you across workspaces, show-desktop minimizes everything and brings it back, workspaces can be duplicated with their layout, and floating windows arrange into a grid — all from the command palette',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Vector transforms: Rotate/Reflect (including angle axis)/Scale/Shear dialogs about a 3×3 reference point with copy and scale-strokes, Transform Each with preview and seeded random, pattern/gradient-only transforms, free/perspective distort, Smart Guide snap hints, and unit expressions like 10mm+5pt in numeric fields',
    surface: 'Vector → Select',
  },
  {
    date: '2026-12-27',
    title:
      'Workspaces grew up: rename and reorder them in the window overview, jump to the next or previous workspace with Ctrl+arrows, send a window to the neighbouring workspace and follow it, and cascade, centre or cycle your floating windows from the command palette',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains Sort & Filter in its sidebar: sort a range A to Z or Z to A with headers, filter rows by contains with clear, remove duplicate rows, and split text into columns by delimiter — all computed server-side',
    surface: 'Sheet',
  },
  {
    date: '2026-12-27',
    title:
      'Window rules editor in Settings: decide how any panel opens — floating or tiled, snapped, always on top, or on a chosen workspace — with glob matches like editor:* and a tester that shows which rule wins',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Debt work now has a picker: files are ranked by how often they change, how branchy they are, and whether any unit test touches them, so refactoring slots go to the real hotspots first',
    surface: 'Autonomy',
  },
  {
    date: '2026-12-27',
    title:
      'PCB design blocks: save a schematic selection or whole sheet as a reusable block with preview, keep a project/account block library with search and JSON export/import, place instances with fresh references and per-instance field values, clean up dangling wires and labels with a report, and align off-grid items to the grid',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains Find & Replace in its sidebar: find all by value or formula with match-case, entire-cell and Excel wildcards, replace all server-side, plus Go To (reference or defined name) and Go To Special (constants, formulas, blanks, precedents, dependents and more)',
    surface: 'Sheet',
  },
  {
    date: '2026-12-27',
    title:
      'Vector type depth: type inside a closed path, text wrap with offset/invert, type-area rows/columns/gutters/inset/first-baseline/auto-size, Fit Headline, paragraph composer with hyphenation and justification options, tabs with leaders, keep options, Touch Type per-character transforms, spellcheck, missing-font substitution, stylistic sets 1–20 and text variables',
    surface: 'Vector → Type',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains a much broader function library (financial, engineering, database, regex, working-day and more) plus an Insert Function browser in its sidebar: search by name, filter by category, read the signature, and insert into a cell',
    surface: 'Sheet',
  },
  {
    date: '2026-12-27',
    title:
      'Document Mailings: mail-merge wizard with CSV recipients, address block and greeting line, merge fields, preview navigation, finish-and-merge download, plus envelopes and labels',
    surface: 'Document',
  },
  {
    date: '2026-12-27',
    title:
      'Density can now differ per region: make the sidebar compact while the main area stays comfortable, or set titlebar and status bar independently — each region inherits the global density until you choose otherwise',
    surface: 'Settings → Appearance',
    target: { kind: 'settings', sectionId: 'appearance', fieldKey: 'appearance.densitySidebar' },
  },
  {
    date: '2026-12-27',
    title:
      'Vector patterns: grid, brick and hex tile types with tile width/height and overlap, pattern editing options, transform-tile-only controls, library presets, pattern maker from selection, and expand pattern fill to objects',
    surface: 'Vector → Appearance',
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Particles & Hair: add emitter or hair systems to any mesh, tune emission, velocity, physics, children and kink, groom strands with comb/length/puff/cut/smooth, bake the cache, and convert hair to curves or particles to a point cloud — viewport draws the same deterministic evaluation',
    surface: '3D Model sidebar → Particles & Hair',
  },
  {
    date: '2026-12-27',
    title:
      'The todo list now puts Priority above Active, with unnumbered sections and numbered entries you can move by number',
    surface: 'TODO',
  },
  {
    date: '2026-12-27',
    title:
      'Image interactive checks: mixer-brush stroke simulation with wet/mix/flow sliders over your image, content-aware sampling mask preview, screen-reader announcements in English, Czech and Slovak, and 14 verified interactive checks covering variable fonts, presence, keyboard-only editing, autosave and recovery',
    surface: 'Image',
  },
  {
    date: '2026-12-27',
    title:
      'CAD sketches can sit on XY/XZ/YZ, construction planes, top/bottom faces or tangent to a cylinder, with flip/swap orientation, construction/centreline/reference entity roles, sketch points, text that explodes to profile geometry (straight or on a path), projected origin axes, and DXF/SVG curve import into the active sketch',
    surface: 'CAD',
  },
  {
    date: '2026-12-27',
    title:
      'GitHub team, Actions secret and variable forms now explain blank fields inline with a summary and focus, instead of sitting on a silently disabled button',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Windows now minimise with an effect: scale shrinks into the dock or taskbar icon, genie squeezes in macOS-style, or none for instant — restore plays it in reverse, and reduced motion always wins',
    surface: 'Settings → Appearance',
    target: {
      kind: 'settings',
      sectionId: 'appearance',
      fieldKey: 'appearance.windowMinimizeEffect',
    },
  },
  {
    date: '2026-12-27',
    title:
      '3D Model Geometry Nodes: build node groups with typed sockets and fields, scatter instances over surfaces, store named attributes, and drive it all from a Geometry Nodes modifier with exposed inputs — spreadsheet and warnings included',
    surface: '3D Model sidebar → Geometry Nodes',
  },
  {
    date: '2026-12-27',
    title:
      'Remote tab: daemon health warnings, HTTPS cert domains, per-peer direct-or-relay connection detail with traffic and last-seen, and a one-click Tailscale bug report ID',
    surface: 'Remote',
  },
  {
    date: '2026-12-27',
    title:
      'Video hard limits stated plainly: DRM/EME, Dolby Vision/Atmos/DTS:X, Blu-ray BD-J/AACS, DVD CSS/region, hardware codecs, bitstream passthrough, codec patents and capture/disc access — each with this client’s live probe verdict and a workaround',
    surface: 'Video',
  },
  {
    date: '2026-12-27',
    title:
      'Agent guidance is now split per area (server, components, lib, panels, scripts, tests, profiles) so each change loads only the rules for the code it touches',
    surface: 'Autonomy',
  },
  {
    date: '2026-12-27',
    title:
      'Remote tab: switch between tailnet accounts, check Tailnet Lock state, see subnet routes still waiting for admin approval, toggle the Tailscale SSH server, and serve mappings under a path',
    surface: 'Remote',
  },
  {
    date: '2026-12-27',
    title:
      'PCB board setup: rename layers and set their type, toggle technical layers, set per-layer opacity, solo a layer, save layer presets, pick or import a board colour theme, edit the physical stackup entry by entry with finish and mask/silk colours, place board/aux/grid origins, and snap magnetically to pads, track ends, graphics and origins',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Blank forms explain themselves in more places: Code Save as, Diagram rename and Image preset groups now show a required marker, inline + summary errors and focus the field instead of a silently disabled button',
    surface: 'Forms',
  },
  {
    date: '2026-12-27',
    title:
      'PCB schematic graphics: add text, text boxes, shapes, images and tables to a schematic, set paper size, orientation, margins and title block, follow hyperlinks into the Browser panel, and plot the schematic to PDF, SVG, DXF, HPGL or PostScript in colour or black-and-white',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'Remote tab: advertise subnet routes and exit node, check DNS status, manage individual Serve mappings, and Whois any peer',
    surface: 'Remote',
  },
  {
    date: '2026-12-27',
    title:
      'Desktop windows, round two: each workspace remembers its own tiling layout and shows a live mini-map in the overview, drag a tiled window header onto another window to swap them (or to an edge to snap), move/resize floating windows from the keyboard, and set window rules so a panel always opens floating, tiled, snapped or on a chosen workspace',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'More small forms explain themselves: creating a branch with no name, renaming a database table to nothing, and adding a video playlist with no name now show a named error and focus the field instead of a greyed-out button',
    surface: 'Source Control / Database / Video',
  },
  {
    date: '2026-12-27',
    title:
      'Proper desktop windows: tiling layouts (columns, rows, grid, main + stack, spiral, monocle), floating windows with snap-to-edge preview, always-on-top, picture-in-picture and minimize, workspaces you can move windows between, and a window overview — all from the command palette or keyboard',
    surface: 'Window manager',
  },
  {
    date: '2026-12-27',
    title:
      'Remote tab gains netcheck diagnostics, Taildrop file send/receive, key-expiry warnings, and a supervised managed Tailscale daemon with SOCKS5 tailnet egress',
    surface: 'Remote',
  },
  {
    date: '2026-12-27',
    title:
      'CAD export: STEP AP203/AP214/AP242 with assembly structure, names and colours, IGES, refined STL, 3MF/OBJ/glTF/USD/PLY meshes, selected-component and per-component batch export, sketch and flat-pattern DXF, BOM CSV/XLSX, parameters, CAM setup sheet and simulation/drawing reports',
    surface: 'CAD → Export',
  },
  {
    date: '2026-12-27',
    title:
      'CAD import: open STEP/IGES solids, DXF/SVG sketches and STL/OBJ/PLY/3MF mesh bodies as editable base features (unit detection, healing, import as body/component/new design), insert a linked component from another design, or drop in an ISO standard part (screws, bolts, nuts, washers, dowel pins) generated as editable features',
    surface: 'CAD → Import',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code commands work from the palette: Show Extensions (language servers), Open Folder (workspace picker), Run Task (package.json scripts and .vscode/tasks.json in the terminal), Configure Snippets (workspace .code-snippets expanding in the editor), Settings Sync, Check for Updates, and Go to Symbol in Workspace — general commands any profile can bind, VS Code keymap in the VS Code profile',
    surface: 'Editor / Terminal / Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Image detail checks: colour table extracted from your image with hue/luminance/popularity sorting and .act export, HDR histogram with exposure readout, colour-blind and duotone proof previews, layer bounds with off-canvas flags, and 20 verified detail checks covering type, shapes, proof presets and more',
    surface: 'Image → Detail checks',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code settings as general settings: file watcher exclude globs, welcome walkthroughs on install, telemetry level, update channel, and extensions auto-update / ignore recommendations — VS Code defaults in the VS Code profile',
    surface: 'Settings / Workspace',
  },
  {
    date: '2026-12-27',
    title:
      'Music → Residency shows where every copy of each recording lives (this device, server, remote, relay, YouTube), with storage filters, usage by location and a preferred-copy choice',
    surface: 'Music → Residency',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code theme colours resolve exactly: find-widget toggle, peek view border/editor/result, merge editor headers, and the inactive-window title bar — dedicated theme variables any profile can set, Dark Modern values in the VS Code profile',
    surface: 'Settings / Themes / Editor',
  },
  {
    date: '2026-12-27',
    title:
      'Rail overflow menu: set Rail overflow to Overflow menu and pinned apps that no longer fit the activity bar, taskbar or dock move behind a more button with a count badge — the active app always stays visible',
    surface: 'Settings → Layout',
  },
  {
    date: '2026-12-27',
    title:
      'More small forms explain themselves: splitting a PDF with no page range, publishing a release with no tag, and creating a CAD branch with no name now show a named error and focus the field instead of a silently disabled button',
    surface: 'Document / Repository / CAD',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code theme colours resolve exactly in the editor: inactive selection, word highlight, whitespace, active indent guide, bracket match, error/warning/info squiggles, gutter change bars, minimap and its slider, hover and suggest widgets — dedicated theme variables any profile can set, Dark Modern values in the VS Code profile',
    surface: 'Settings / Themes / Editor',
  },
  {
    date: '2026-12-27',
    title:
      'Document References: table of contents from headings, footnotes and endnotes, captions with chapter numbering, citations and bibliography in APA/MLA/Chicago/Harvard/IEEE/Turabian, index marks with concordance, and table of authorities — all derived from the document and exported to PDF',
    surface: 'Document → References',
  },
  {
    date: '2026-12-27',
    title:
      'Small forms explain themselves: saving a 3D brush asset with no name, adding a point-cloud attribute with a blank or duplicate name, and registering a CAD add-in with an empty or invalid manifest now show a named error and focus the field instead of a silently disabled button',
    surface: '3D Model / CAD',
  },
  {
    date: '2026-12-27',
    title:
      'Repository settings and admin in Repository now follow the app language (English, Czech, Slovak), including general settings, collaborators, rulesets, webhooks, Actions secrets, environments, deploy keys, Pages, moderation and the danger zone',
    surface: 'Repository → Settings',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code theme colours resolve exactly: list highlight, button hover, menu and quick-input selection, notification centre header, breadcrumbs, tree indent guides and git decoration colours in Explorer — dedicated theme variables any profile can set, Dark Modern values in the VS Code profile',
    surface: 'Settings / Themes / Explorer',
  },
  {
    date: '2026-12-27',
    title:
      'PCB board sync: Update PCB from schematic now shows a change report first (added, removed, changed, warnings) with match-by-reference or UUID-path, reassign-footprints and delete-extra options; back-annotate reference/value/footprint changes to the schematic, and cross-probe between symbol and footprint both ways',
    surface: 'PCB',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code theme colours resolve exactly: scrollbar hover/active, editor group header, panel titles, sidebar section headers, list selection, input background/placeholder, selection and error colours — dedicated theme variables any profile can set, Dark Modern values in the VS Code profile',
    surface: 'Settings / Themes',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Transitions: the full Subtle and Exciting gallery (Fade to Morph, Cube, Vortex and Dynamic Content) with Effect Options per transition, preview and auto-preview, transition sounds with loop, Apply to All or Section, Transition Painter, and a reduced-motion fallback — transitions round-trip through .pptx including Morph',
    surface: 'Slide',
  },
  {
    date: '2026-12-27',
    title:
      'Vector strokes: align dashes to corners and path ends (lengths adjust to fit), preview bounds include stroke weight, caps, arrowheads and width profiles, and Outline Stroke expands dashes, arrowheads and variable width faithfully',
    surface: 'Vector → Appearance',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code settings as general settings: panel alignment, preferred dark/light colour themes for auto-detect, editor actions location, terminal tabs on/off, and hot exit (prompt before leaving with unsaved editors when off) — VS Code defaults in the VS Code profile',
    surface: 'Settings / Workbench',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Design: a 12-theme gallery with live previews and custom themes, browse .thmx/.potx theme files, colour/font/effect/background variants, 12 theme colours, slide-size presets with maximize/fit resizing, Format Background (solid, gradient, picture, texture, pattern), hide background graphics, apply a theme to one slide or all, and Design Ideas you can apply, dismiss or refresh',
    surface: 'Slide',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains a Name Manager plus conditional formatting and data validation editors in its sidebar: define names (workbook or sheet scope, with comments), create names from a header row, add highlight/top-10/duplicate/formula rules, set validation criteria with prompts and error alerts, and circle invalid data using server evaluation',
    surface: 'Sheet',
  },
  {
    date: '2026-12-27',
    title:
      'More VS Code settings as general settings: file associations (glob to language), default file encoding, native title bar style, editor tabs multiple/single/none, and git autofetch with period — VS Code defaults in the VS Code profile',
    surface: 'Settings / Editor / Source Control',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Media: video and audio from device or YouTube/Vimeo/online URL, record audio and screen, cameo placeholders, playback controls with trim, fade, poster and playback options, WebVTT captions, animated GIF and SVG-to-shapes, and linked/embedded media management',
    surface: 'Slide',
  },
  {
    date: '2026-12-27',
    title:
      'Document Layout tab: Page Setup with margins/gutter, orientation and custom paper size, columns (presets, widths, line between), page/column/wrapping breaks, line numbers, hyphenation with manual review, and numeric indent/spacing controls — editor and PDF export follow',
    surface: 'Document → Layout',
  },
  {
    date: '2026-12-27',
    title:
      'Explorer file nesting: related files nest under a parent file (app.js and app.d.ts under app.ts, lockfiles under package.json) with editable patterns and expand-by-default control — general settings, VS Code defaults in the VS Code profile',
    surface: 'Explorer / Settings',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Comments & Text: comment threads on slides, objects and text ranges with replies and resolve, horizontal/vertical text boxes, Header & Footer with date/footer/slide number, WordArt styles, date and slide-number fields, equations with linear-to-professional conversion, symbol and emoji pickers, and OLE object records',
    surface: 'Slide',
  },
  {
    date: '2026-12-27',
    title:
      'Music queue knows its context: queued songs play in order, then your album or playlist resumes where it left off, and the queue shows total time, time remaining and when it ends',
    surface: 'Music → Queue',
  },
  {
    date: '2026-12-27',
    title:
      'Git stash and merge: stash changes (with optional message and untracked files), pop the latest stash, and merge another branch into the current one from Source Control — also in the command palette as git.stash and git.merge',
    surface: 'Source Control / Command palette',
  },
  {
    date: '2026-12-27',
    title:
      'Zed profile: One Dark and One Light with exact Zed colours, project panel, flat tabs and no activity bar — plus import any Zed theme JSON as a colour profile',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'Editor options depth: word wrap modes (off/on/column/bounded) with wrap column and wrapping indent, line number modes, glyph margin, overview ruler, line highlight, cursor width, and minimap side/scale/slider — all general settings, with VS Code defaults in the VS Code profile',
    surface: 'Settings → Editor / VS Code profile',
  },
  {
    date: '2026-12-27',
    title:
      'Slide File section: document properties (author, keywords, category…) that round-trip through .pptx, Info readout, Save As to Dockflow/.pptx/PDF, mark as final, Document Inspector with remove-all, pinned Recent presentations, and AutoRecover restore offers',
    surface: 'Slide',
  },
  {
    date: '2026-12-27',
    title:
      'More small forms explain themselves: adding or renaming a Database column and saving a Music smart playlist with an empty name now show a named error and focus the field instead of a silently disabled button',
    surface: 'Database / Music',
  },
  {
    date: '2026-12-27',
    title:
      'Small forms explain themselves: an invalid OTP URI in Keychain, creating a Document style with no name or no selection, and posting an empty Document comment now show a named error and focus the field instead of silently doing nothing',
    surface: 'Keychain / Document',
  },
  {
    date: '2026-12-27',
    title:
      'VS Code commands batch 3: Go to Line, Go to Symbol, Find/Replace in Files, new terminal, focus first editor group, navigate back/forward through panel history, Open Recent, new/close window, move panel to secondary sidebar, and Git create-branch/checkout — in the palette under their VS Code ids with VS Code keybindings in the VS Code profile',
    surface: 'Command palette / VS Code profile',
  },
  {
    date: '2026-12-27',
    title:
      'Import theme files from other platforms: Windows .theme files, Windows Terminal colour schemes and iTerm2 .itermcolors join VS Code themes — each becomes an editable colour profile',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'VS Code commands batch 2: 19 editor actions (format, rename, go to definition, quick fix, multi-cursor, next problem and more) plus full screen, Show Search, Save All, settings/keybindings JSON, icon theme, profiles and activity-bar toggle — all in the palette under their VS Code ids, with VS Code keybindings in the VS Code profile',
    surface: 'Command palette / VS Code profile',
  },
  {
    date: '2026-12-27',
    title:
      'Image print & prepress: proof, separation and overprint previews with ink-limit and rich-black readout, halftone screening (frequency/angle/dot shape), trap preview, and PDF/X export with output intent, crop/registration marks, spot plates and a validation report',
    surface: 'Image → Print & prepress',
  },
  {
    date: '2026-12-27',
    title:
      'VS Code theme import now understands 107 colour keys (activity bar, tabs, terminal ANSI, diff, menus, git decorations and more), and the VS Code profile sets exact Dark Modern values for them',
    surface: 'Profiles → Import VS Code theme',
  },
  {
    date: '2026-12-27',
    title:
      'GitHub Projects in Repository now follow the app language (English, Czech, Slovak), including the project list, board/table/roadmap views, fields, workflows and status updates',
    surface: 'Repository → Projects',
  },
  {
    date: '2026-12-27',
    title:
      'PCB annotation & ERC: annotate the whole hierarchy by first-free or by-sheet numbering with a preview, rename references with duplicate detection, click ERC markers to locate them, exclude markers with a comment, tune rule severities and the pin-conflict matrix, with live ERC from the server as you edit',
    surface: 'PCB',
  },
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
    surface: 'Chat / Repository / Source Control',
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
      'Workbench behaviour settings: compact activity bar, Explorer type-ahead keyboard navigation (jump / highlight / filter), secondary sidebar default visibility, always-visible view actions, chat button in the command centre, and title bar auto/never/windowed visibility',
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
    title: 'Send key setting: make Enter add a line and Cmd/Ctrl+Enter send in chat',
    surface: 'Settings → Chat',
  },
  {
    date: '2026-12-27',
    title:
      'Explore GitHub in-app: trending, topics and Marketplace, plus import any git repository by mirror clone',
    surface: 'Repository → Explore',
  },
  {
    date: '2026-12-27',
    title: 'Chat drafts survive switching, closing and reloading — restored with a note',
    surface: 'Chat',
  },
  {
    date: '2026-12-27',
    title: 'Notification badge tells the truth: outcomes recorded once, no loading entries',
    surface: 'Status bar → Notifications',
  },
  {
    date: '2026-12-27',
    title: 'Optional OS notifications: long tasks banner you when Dockflow is in the background',
    surface: 'Settings → General',
  },
  {
    date: '2026-12-27',
    title:
      'Search editors: open results as an editor tab with context lines, rerun, and match highlighting when you jump to a result',
    surface: 'Sidebar Search',
  },
  {
    date: '2026-12-27',
    title:
      'Search view completed: open-editors-only, collapse all, clear/refresh, per-match replace preview and replace-single, smart case',
    surface: 'Sidebar Search',
  },
  {
    date: '2026-12-27',
    title:
      'Repository wikis in-app: browse, search, edit and see page history without leaving Dockflow',
    surface: 'Repository → Wiki',
  },
  {
    date: '2026-12-27',
    title:
      'Live dock and activity-bar preview in Settings — placement, size, magnification and labels as you change them',
    surface: 'Settings → Pinned panels',
  },
  {
    date: '2026-12-27',
    title:
      'Optional sound cues for notifications — success rises, errors fall, quiet hours stay silent',
    surface: 'Settings → General',
  },
  {
    date: '2026-12-27',
    title:
      'Notification preferences per category and quiet hours — warnings and errors still get through',
    surface: 'Settings → General',
  },
  {
    date: '2026-12-27',
    title: 'A did-you-know tip on the empty workspace, one a day, dismissible forever',
    surface: 'Empty workspace',
  },
  {
    date: '2026-12-27',
    title: 'Help is searchable: Cmd+K finds vault, SSH host and report-a-problem answers',
    surface: 'Command palette',
  },
  {
    date: '2026-12-27',
    title: 'Counts and percents follow your language too — grouping, decimals and all',
    surface: 'Chat, Repository, Database',
  },
  {
    date: '2026-12-27',
    title: 'Times and file sizes speak your language; hover a relative time for the exact moment',
    surface: 'Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Organisation settings in the Repository panel: profile, member privileges, Actions, secrets, audit log and SAML state',
    surface: 'Repository → Organisations → Settings',
  },
  {
    date: '2026-12-27',
    title: 'Repository PRs: split diffs, viewed files, Copilot assignee, project picker',
    surface: 'Repository panel',
  },
  {
    date: '2026-12-27',
    title:
      'Repository Actions: edit workflow files, start from templates, see billing minutes, compare release tags',
    surface: 'Repository → Actions',
  },
  {
    date: '2026-12-27',
    title: 'Profiles can extend another profile and ship their own keyboard shortcuts',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title: 'See exactly what a profile changes versus the defaults, layer by layer',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title:
      'Advanced surfaces introduce themselves: shell layout, theme stack and context-menu editors explain what they do on first open',
    surface: 'Settings → Profiles / Context menu, shell layout edit',
  },
  {
    date: '2026-12-27',
    title: 'Settings search speaks your words: try "dark", "taskbar" or "tmavý"',
    surface: 'Settings search',
  },
  {
    date: '2026-12-27',
    title:
      'Density per surface (chrome, lists, forms, chat) and a touch mode with 44px targets in Settings',
    surface: 'Settings → Appearance',
  },
  {
    date: '2026-12-27',
    title: 'First-use coach marks point out the omnibar, toolbar, pinned apps and context menus',
    surface: 'Shell',
  },
  {
    date: '2026-12-27',
    title: "What's new entries now open the changed surface directly",
    surface: "Help → What's new",
    target: { kind: 'help', section: 'whats-new' },
  },
  {
    date: '2026-12-27',
    title: 'Colour-blind-safe accent presets and a minimum UI font size in Settings',
    surface: 'Settings → Appearance',
    target: { kind: 'settings', sectionId: 'appearance', fieldKey: 'appearance.accentPreset' },
  },
  {
    date: '2026-12-27',
    title:
      'Pick a look on first run: Dockflow, VS Code, Claude, ChatGPT, macOS or Windows, applied instantly',
    surface: 'Welcome',
  },
  {
    date: '2026-12-27',
    title: 'Czech and Slovak are complete again — every string checked in all three languages',
    surface: 'Language',
    target: { kind: 'settings', sectionId: 'general', fieldKey: 'general.language' },
  },
  {
    date: '2026-12-27',
    title:
      'VS Code commands and keymap: Ctrl+Shift+P, Ctrl+P, Ctrl+B/J, terminal and git commands in the palette',
    surface: 'Command palette',
  },
  {
    date: '2026-12-27',
    title: 'Workspace settings: file auto-save, Explorer sort/reveal, window title, git sync',
    surface: 'Settings → Workspace',
  },
  {
    date: '2026-12-27',
    title: 'Editor settings: font, guides, folding, minimap, hints and more in Settings → Editor',
    surface: 'Settings → Editor',
  },
  {
    date: '2026-12-27',
    title:
      'Video snapshots: subtitle/adjustment/crop toggles, sequential save folder, copy frame, burst/scene extraction',
    surface: 'Video panel → Snapshot & frames',
  },
  {
    date: '2026-12-27',
    title: 'Video preferences: every VLC preference area, searchable advanced tree, import/export',
    surface: 'Video panel / Settings → Video',
  },
  {
    date: '2026-12-27',
    title: 'Empty workspace is a launchpad: recent files, conversations and pinned apps',
    surface: 'Empty workspace',
  },
  {
    date: '2026-12-27',
    title: 'UI zoom 80-150% in Settings, on its own shortcuts',
    surface: 'Settings → Appearance',
    target: { kind: 'settings', sectionId: 'appearance', fieldKey: 'appearance.uiScale' },
  },
  {
    date: '2026-12-27',
    title: 'Contextual help: a ? on Keychain, Database, Diagram and Settings explains the surface',
    surface: 'Toolbar',
    target: { kind: 'help', section: 'context' },
  },
  {
    date: '2026-12-27',
    title: 'Help centre: guided tour, setup checklist, diagnostics report',
    surface: 'Help menu',
    target: { kind: 'help', section: 'tour' },
  },
  {
    date: '2026-12-27',
    title: 'SSH hosts: switch the whole workspace to another machine',
    surface: 'Status bar host switcher',
  },
  {
    date: '2026-12-27',
    title: 'Language servers in the editor and for agents',
    surface: 'Document app (code mode)',
    target: { kind: 'panel', panelId: 'document' },
  },
  {
    date: '2026-12-27',
    title: 'Profiles keep their own settings; VS Code, macOS, Windows, ChatGPT looks',
    surface: 'Settings → Profiles',
    target: { kind: 'panel', panelId: 'settings' },
  },
  {
    date: '2026-12-27',
    title:
      'CAD viewport: standard views, ViewCube, named views, section plane, measure and selection sets',
    surface: 'CAD panel',
  },
  {
    date: '2026-12-27',
    title: 'CAD sketch geometry: builders, patterns, offset, fillet, health checks and snaps',
    surface: 'CAD panel',
  },
  {
    date: '2026-12-27',
    title: 'Keyboard shortcut cheat sheet and offline banner',
    surface: 'Help menu',
    target: { kind: 'help', section: 'tour' },
  },
  {
    date: '2026-12-27',
    title:
      'PCB symbols: chooser with favourites, multi-unit parts, De Morgan bodies, properties dialog',
    surface: 'PCB panel',
  },
  {
    date: '2026-12-27',
    title: 'Repository fully localised EN/CS/SK, including repo home, profile and create dialogs',
    surface: 'Repository panel',
  },
  {
    date: '2026-12-27',
    title: 'Canonical TODO list: active work, backlog, decisions, done',
    surface: 'TODO.md',
  },
  {
    date: '2026-12-27',
    title: 'TODO list lettered sections with stable item IDs (A1, B3…)',
    surface: 'TODO.md',
  },
  {
    date: '2026-12-27',
    title: 'PCB variant/field and 3D group import forms explain blank, duplicate and invalid JSON',
    surface: 'PCB / 3D Model',
  },
  {
    date: '2026-12-27',
    title: 'Vector Align: key object/artboard, distribute spacing, pixel grid, glyph bounds',
    surface: 'Vector panel',
  },
  {
    date: '2026-12-27',
    title: 'Slide clipboard: Paste Special, Format Painter, clipboard pane, thumbnail multi-select',
    title:
      'Slide clipboard: Paste Special, Format Painter, clipboard pane, thumbnail multi-select',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-27',
    title: 'Slide clipboard: Paste Special, Format Painter, clipboard pane, thumbnail multi-select',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-27',
    title:
      'CAD sketch dimensions: ordinate, auto-dimension, expression entry, constraint glyphs and inference',
    surface: 'CAD panel',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Font: family/size pickers, text effects, change case, highlight, Font dialog, missing-font warning',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet: workbook properties, custom properties, Mark as Final, Inspect, accessibility + compatibility checks, Save As',
    surface: 'Sheet panel',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Paragraph: bullets, numbering, multilevel lists, line spacing, columns, ruler tab stops, AutoFit',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-27',
    title:
      'Vector View: rulers, grid, guides, navigator, trim/presentation, outline preview, perspective presets',
    surface: 'Vector panel',
  },
  {
    date: '2026-12-27',
    title: 'Music playback: normalisation, tone/balance/night DSP, buffered seek, resume',
    surface: 'Music panel',
  },
  {
    date: '2026-12-27',
    title: 'Music Free sources: Internet Archive, Audius, Jamendo, licence badges + download',
    surface: 'Music panel',
  },
  {
    date: '2026-12-27',
    title: 'Video Menus: VLC menu tree with live disabled reasons, command ids and MCP tools',
    surface: 'Video panel',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Editing: Find/Replace with highlighting, undo history, Repeat, AutoCorrect and AutoFormat as you type',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-27',
    title:
      'Worktree/branch lifetime audit: safe-remove, merged-dirty, stale, orphan classification',
    surface: 'Autonomy scripts / Repository',
    surface: 'Autonomy scripts',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Insert: table grid/dialog/draw/embedded spreadsheet, pictures, stock + online search, screenshot, photo album, placeholder',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Draw: pen/highlighter/pencil ink with pressure, erasers, lasso, ruler, Ink to Shape, Ink Replay',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-27',
    title:
      'Autonomy metrics: merge/revert/fix/conflict-repair rates + integration backlog from git history',
    surface: 'Autonomy scripts',
  },
  {
    date: '2026-12-27',
    title:
      'Worktree/branch lifetime audit: safe-remove, merged-dirty, stale, orphan classification',
    surface: 'Autonomy scripts / Repository',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet gains Cells & sheets: insert/delete cells, rows, columns and sheets with reference rewriting, clear, AutoFit, hide, rename, move/copy and tab colours',
    surface: 'Sheet panel',
  },
  {
    date: '2026-12-27',
    title: 'Sheet Format: font, borders, alignment, merge and number formats with preview',
    surface: 'Sheet panel',
  },
  {
    date: '2026-12-27',
    title:
      'Video Effects & filters: named catalogue, chain editor with presets and CPU cost, threshold, channel matrix, live adjustments',
    surface: 'Video panel',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet Styles: Excel cell-style gallery, custom styles from selection, merge styles, Format as Table light/medium/dark with banding options',
    surface: 'Sheet panel',
  },
  {
    date: '2026-12-27',
    title:
      'CAD hole & thread: ISO/UNC/UNF/BSP/NPT fits, concentric placement, cosmetic and modelled threads',
    surface: 'CAD panel',
  },
  {
    date: '2026-12-27',
    title:
      'Vector Verification: fixture corpus, round-trip/visual/colour/type diffs, performance fixtures',
    surface: 'Vector panel',
  },
  {
    date: '2026-12-27',
    title:
      'Sheet Tables: insert bound Excel tables with headers choice, total-row aggregates, calculated columns, structured references like Sales[Qty], remove duplicates, xlsx table round-trip',
    surface: 'Sheet panel',
  },
  {
    date: '2026-12-27',
    title:
      'Video Encoding matrix: muxer/encoder catalogue, CBR and maxrate caps, GOP/B-frames/tune/profile/level, fragmented MP4, raw stream, job retry',
    surface: 'Video panel',
  },
  {
    date: '2026-12-27',
    title:
      'Video Session & state: restore/recovery plans, per-file state, audio-focus and ducking policy, sleep timer, wake status, state export/import',
    surface: 'Video panel',
  },
  {
    date: '2026-12-27',
    title:
      'Document Styles: full Word catalogue, style-set gallery (Default to Word 2013), latent/linked styles, clear-direct vs clear-style, style separator',
    surface: 'Document panel',
  },
  {
    date: '2026-12-27',
    title:
      'Document gains Sections: next/continuous/even/odd section breaks with per-section page setup, header/footer link-to-previous, page-number restart and master-document subdocuments',
    surface: 'Document panel',
  },
  {
    date: '2026-12-27',
    title: 'Music Radio: song/artist/genre/mood seeded radio, ICY artwork lookup',
    title:
      'Music Radio: song/artist/genre/mood seeded radio, ICY artwork lookup',
    surface: 'Music panel',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Illustrations & Links: icon library, SmartArt, chart gallery + data editor, hyperlinks, actions, Zoom links',
    surface: 'Slide panel',
  },
];
