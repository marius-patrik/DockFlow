export interface WhatsNewEntry {
  date: string;
  title: string;
  surface: string;
}

/** Newest first. Each entry names the surface it changed (§16 P1). */
export const WHATS_NEW: WhatsNewEntry[] = [
  {
    date: '2026-12-28',
    title:
      'More VS Code commands work from the palette: Show Extensions (language servers), Open Folder (workspace picker), Run Task (package.json scripts and .vscode/tasks.json in the terminal), Configure Snippets (workspace .code-snippets expanding in the editor), Settings Sync, Check for Updates, and Go to Symbol in Workspace — general commands any profile can bind, VS Code keymap in the VS Code profile',
    surface: 'Editor / Terminal / Settings',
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
      'More VS Code theme colours resolve exactly: find-widget toggle, peek view border/editor/result, merge editor headers, and the inactive-window title bar — dedicated theme variables any profile can set, Dark Modern values in the VS Code profile',
    surface: 'Settings / Themes / Editor',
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
      'More VS Code theme colours resolve exactly: list highlight, button hover, menu and quick-input selection, notification centre header, breadcrumbs, tree indent guides and git decoration colours in Explorer — dedicated theme variables any profile can set, Dark Modern values in the VS Code profile',
    surface: 'Settings / Themes / Explorer',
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
      'More VS Code settings as general settings: panel alignment, preferred dark/light colour themes for auto-detect, editor actions location, terminal tabs on/off, and hot exit (prompt before leaving with unsaved editors when off) — VS Code defaults in the VS Code profile',
    surface: 'Settings / Workbench',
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
      'Explorer file nesting: related files nest under a parent file (app.js and app.d.ts under app.ts, lockfiles under package.json) with editable patterns and expand-by-default control — general settings, VS Code defaults in the VS Code profile',
    surface: 'Explorer / Settings',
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
      'Editor options depth: word wrap modes (off/on/column/bounded) with wrap column and wrapping indent, line number modes, glyph margin, overview ruler, line highlight, cursor width, and minimap side/scale/slider — all general settings, with VS Code defaults in the VS Code profile',
    surface: 'Settings → Editor / VS Code profile',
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
      'VS Code commands batch 2: 19 editor actions (format, rename, go to definition, quick fix, multi-cursor, next problem and more) plus full screen, Show Search, Save All, settings/keybindings JSON, icon theme, profiles and activity-bar toggle — all in the palette under their VS Code ids, with VS Code keybindings in the VS Code profile',
    surface: 'Command palette / VS Code profile',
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
    title: 'Colour-blind-safe accent presets and a minimum UI font size in Settings',
    surface: 'Settings → Appearance',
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
  },
  {
    date: '2026-12-27',
    title: 'Contextual help: a ? on Keychain, Database, Diagram and Settings explains the surface',
    surface: 'Toolbar',
  },
  {
    date: '2026-12-27',
    title: 'Help centre: guided tour, setup checklist, diagnostics report',
    surface: 'Help menu',
  },
  {
    date: '2026-12-27',
    title: 'SSH hosts: switch the whole workspace to another machine',
    surface: 'Status bar host switcher',
  },
  {
    date: '2026-12-27',
    title: 'Language servers in the editor and for agents',
    surface: 'Code panel',
  },
  {
    date: '2026-12-27',
    title: 'Profiles keep their own settings; VS Code, macOS, Windows, ChatGPT looks',
    surface: 'Settings → Profiles',
  },
  {
    date: '2026-12-27',
    title: 'Keyboard shortcut cheat sheet and offline banner',
    surface: 'Help menu',
  },
  {
    date: '2026-12-27',
    title:
      'PCB symbols: chooser with favourites, multi-unit parts, De Morgan bodies, properties dialog',
    surface: 'PCB panel',
  },
];
