/** What's-new entries, part 1 of 4 — merged by ../whats-new.ts. */
import type { WhatsNewEntry } from '../whats-new';

export const WHATS_NEW_PART: WhatsNewEntry[] = [
  {
    date: '2027-01-01',
    title:
      'Settings saves from the shell and Preferences now share one save queue, so they no longer conflict with each other',
    surface: 'Preferences / Appearance',
  },
  {
    date: '2026-12-31',
    title:
      'One Settings app: Appearance and the Layout editor are now sections and views inside Preferences — search covers every setting in one place, entering shell layout edit mode opens Preferences at its Layout editor view, old Appearance/Layout tabs and pins restore into it, and the navigation column resizes by drag or arrow keys and remembers its width',
    surface: 'Preferences',
    target: { kind: 'panel', panelId: 'settings' },
  },
  {
    date: '2026-12-31',
    title:
      'Folders open again: clicking a folder in the sidebar Explorer or the Explorer panel expands it and lists its contents, with the hover preview on',
    surface: 'Explorer, sidebar',
    target: { kind: 'panel', panelId: 'files' },
  },
  {
    date: '2026-12-31',
    title:
      'Git blame editor decoration now annotates every line of a commit, hides while the file has unsaved changes, and refreshes after saving',
    surface: 'Editor / Source Control',
  },
  {
    date: '2026-12-31',
    title:
      'One scrollbar in the Source Control diff: the side-by-side Monaco diff no longer shows a duplicate vertical scrollbar on the original pane, and native lists, the shared scroll area and Monaco all share the same adjustable scrollbar width, thumb colours and radius',
    surface: 'Source Control, Editor',
    target: { kind: 'panel', panelId: 'git' },
  },
  {
    date: '2026-12-30',
    title:
      'Plugins view in Preferences: install defaults and per-account enable/disable and load order, diagnostics, and remembered choices for absent plugin folders',
    surface: 'Preferences → Plugins',
    target: { kind: 'settings', sectionId: 'plugins', fieldKey: 'plugins.defaultScope' },
  },
  {
    date: '2026-12-29',
    title:
      'Trash bin for file-like items: restore with name-conflict errors, delete forever, empty trash, automatic purge after the retention period',
    surface: 'Files → Trash',
  },
  {
    date: '2026-12-29',
    title:
      'OpenSubtitles joins Keychain service keys: save your API key with your account username and password in Keychain → Service keys (encrypted for your account, never shown again), test the connection there, and Video subtitle search and download use it — the Video → Subtitles fields edit the same saved key',
    surface: 'Keychain, Video',
    target: { kind: 'panel', panelId: 'keychain' },
  },
  {
    date: '2026-12-29',
    title:
      'Human-verdict polish: account menu opens into the viewport, Preferences left-aligns with an edge scrollbar and no secondary header, tabs stop repeating their label in tooltips, Explorer context menu consolidates into primary verbs and submenus with file names left-aligned, one search highlight and app search input everywhere, panel picker and tab list share canonical rendering, Vector labels stop overlapping, Diagram rail centres, Windows palette follows the overlay-blur token with crisp text, empty tab bars can auto-hide (Windows/macOS profiles), custom wallpapers with upload/fit/opacity/blur/scrim in Appearance, repo selector gets a canonical icon, and the Dockflow profile renders as Dockflow',
    surface: 'Shell, Preferences, Explorer, Appearance',
    target: { kind: 'panel', panelId: 'settings' },
  },
  {
    date: '2026-12-29',
    title:
      'Your own keys, your account: Keychain gains Service keys — save an AI provider key (OpenAI, Anthropic, OpenRouter, Groq or a custom endpoint, with a default model) to power Agent chat and inline assist, and an AcoustID key to identify Music tracks by Chromaprint fingerprint from the metadata view.',
    surface: 'Keychain, Agent, Music, Repository',
    target: { kind: 'panel', panelId: 'keychain' },
  },
  {
    date: '2026-12-28',
    title:
      "What's new prompts you once after an update: entries since your last visit toast with a count and open Help → What's new, where each entry deep-links to the surface it changed",
    surface: 'Help',
    target: { kind: 'help', section: 'whats-new' },
  },
  {
    date: '2026-12-28',
    title:
      'Settings explain themselves: numeric fields say when a value was adjusted to the allowed range, keybindings capture two-stroke chords and the shortcut sheet prints, theme edits undo/redo, Preferences gains a History view with one-click revert, profile imports report what they contained, the account menu shows sync state and every device session with revoke, and unseen updates badge the Help menu',
    surface: 'Preferences, Appearance, Account, Help',
    target: { kind: 'panel', panelId: 'settings' },
  },
  {
    date: '2026-12-28',
    title:
      'Forms explain themselves: creating a GitHub label or milestone, saving a Sheet theme, setting Music artwork from a URL and renaming a genre now label their fields and explain a blank value instead of silently disabling the button',
    surface: 'Repository, Sheet, Music',
  },
  {
    date: '2026-12-28',
    title:
      'Appearance tab owns every appearance setting (layout, profiles & themes, theme variables, pinned panels, window rules, shell-layout editing); Settings is now Preferences with everything else — nothing duplicated',
    surface: 'Appearance / Preferences',
    target: { kind: 'panel', panelId: 'settings' },
  },
  {
    date: '2026-12-28',
    title:
      '3D Model Performance: scene statistics with instancing draw-call analysis, frame-budget estimate, simplify/streaming/LOD plans, dependency-graph tagging, undo memory budget, simulation/render/bake job queue, texture cache and deterministic scene hash',
    surface: '3D Model sidebar → Performance & large scenes',
  },
  {
    date: '2026-12-28',
    title:
      'Image Filters verification: blur/distort/noise/pixelate/render/sharpen/stylize/gallery catalogue with server probes, smart-filter stack and fade, availability matrix and composite preview',
    surface: 'Image panel',
  },
  {
    date: '2026-12-28',
    title:
      'PCB canvas navigation: zoom stays anchored under your cursor, drag to box-select (left-to-right contained, right-to-left intersecting), click repeatedly to cycle overlapping pads/footprints/tracks, PageUp/PageDown switch copper layers, Shift+PageUp swaps the routing layer pair, M flips the board view for bottom-side work, and the ratsnest/zone-fill/footprint-text toggles now change the canvas',
    surface: 'PCB → Board canvas',
    target: { kind: 'panel', panelId: 'kicad' },
  },
  {
    date: '2026-12-28',
    title:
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
  {
    date: '2026-12-28',
    title:
      'Vector web export completed: canvas Slice tool (Shift+K) with per-slice URL/alt/background options, Save for Web colour-table editor with locks, clickable PDF hyperlink annotations, and batch export with live progress and cancel',
    surface: 'Vector → Export',
    target: { kind: 'panel', panelId: 'illustrator' },
  },
  {
    date: '2026-12-28',
    title:
      'Video subtitle provider: add your own OpenSubtitles API key and account in the Subtitles section — stored server-side on your account, never shown again; search/download state plainly when unconfigured',
    surface: 'Video sidebar → Subtitles',
    target: { kind: 'panel', panelId: 'video' },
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
  },
  {
    date: '2026-12-28',
    title:
      'Landing is parallel: bun run land --batches 8 pre-merges stack tips into size-balanced batch branches at once (union-resolved), then lands each batch through one PR',
    surface: 'Repository → landing (.dev/scripts/land-all.ts)',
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
      'CAD form sculpting: start from box, cylinder, sphere, torus, quadball, plane or pipe control nets, edit faces, edges or vertices with soft falloff, subdivide, bridge, crease and mirror, then finish to a solid or surface',
    surface: 'CAD',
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
      'Agent assistant is now for anyone: the pinned conversation connects directly to your own assistant agent over the API, with a per-install display name (DOCKFLOW_ASSISTANT_NAME) instead of a hardcoded one',
    surface: 'Agent',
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
    surface: 'Autonomy tooling (.dev/scripts/merge-forecast.ts)',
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
];
