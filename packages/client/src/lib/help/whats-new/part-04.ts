/** What's-new entries, part 4 of 4 — merged by ../whats-new.ts. */
import type { WhatsNewEntry } from '../whats-new';

export const WHATS_NEW_PART: WhatsNewEntry[] = [
  {
    date: '2026-12-27',
    title:
      'Explore GitHub in-app: trending, topics and Marketplace, plus import any git repository by mirror clone',
    surface: 'Repository → Explore',
  },
  {
    date: '2026-12-27',
    title: 'Agent drafts survive switching, closing and reloading — restored with a note',
    surface: 'Agent',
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
    surface: 'Agent, Repository, Database',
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
      'Density per surface (chrome, lists, forms, agent) and a touch mode with 44px targets in Settings',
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
    surface: '.agents/TODO.md',
  },
  {
    date: '2026-12-27',
    title: 'TODO list lettered sections with stable item IDs (A1, B3…)',
    surface: '.agents/TODO.md',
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
    surface: 'Music panel',
  },
  {
    date: '2026-12-27',
    title:
      'Slide Illustrations & Links: icon library, SmartArt, chart gallery + data editor, hyperlinks, actions, Zoom links',
    surface: 'Slide panel',
  },
  {
    date: '2026-12-29',
    title:
      'Trash bin for file-like items: restore with name-conflict errors, delete forever, empty trash, automatic purge after the retention period',
    surface: 'Files → Trash',
  },
];
