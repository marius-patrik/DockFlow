/** What's-new entries, part 2 of 4 — merged by ../whats-new.ts. */
import type { WhatsNewEntry } from '../whats-new';

export const WHATS_NEW_PART: WhatsNewEntry[] = [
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
];
