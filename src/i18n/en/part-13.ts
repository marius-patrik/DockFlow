/** English translations, part 13 of 17 — merged by ../en.ts. */
export default {
  repository: {
    tab: {
      overview: 'Overview',
      files: 'Files',
      branches: 'Branches',
      commits: 'Commits',
      tags: 'Tags',
      issues: 'Issues',
      pulls: 'Pull requests',
      discussions: 'Discussions',
      wiki: 'Wiki',
      actions: 'Actions',
      releases: 'Releases',
      security: 'Security',
      projects: 'Projects',
      insights: 'Insights',
      packages: 'Packages',
      settings: 'Settings',
    },
    minimize: {
      hidden: 'This comment was hidden.',
      hiddenAs: 'This comment was hidden as {{reason}}.',
      show: 'Show comment',
      hidePeek: 'Hide comment',
      unhide: 'Unhide',
      hideComment: 'Hide comment',
      reason: 'Reason for hiding',
      spam: 'Spam',
      abuse: 'Abuse',
      offTopic: 'Off topic',
      outdated: 'Outdated',
      duplicate: 'Duplicate',
      resolved: 'Resolved',
      couldNotUpdate: 'Could not update comment visibility',
    },
  },
  searchView: {
    matchCase: 'Match case',
    wholeWord: 'Match whole word',
    regex: 'Use regular expression',
    include: 'Files to include (e.g. src/**, *.md)',
    exclude: 'Files to exclude (e.g. **/dist/**)',
    summary: '{{count}} results in {{files}} files',
    replacePreview: '{{count}} replacements in {{files}} files',
    replaced: 'Replaced {{count}} occurrences in {{files}} files',
    replaceFailed: 'Replace failed',
    replaceToggle: 'Replace',
    filtersToggle: 'Files to include/exclude',
    replacePlaceholder: 'Replace…',
    preview: 'Preview',
    replaceAll: 'Replace all',
    useIgnore: 'Use .gitignore / exclude settings',
    followSymlinks: 'Follow symlinks',
  },
  searchEditor: {
    title: 'Search',
    open: 'Open in search editor',
    rerun: 'Rerun search',
    query: 'Search query',
    contextLines: 'Context lines',
    hint: 'Type a query and press Enter to search file names and contents.',
  },
  searchReplaceSingle: 'Replace',
  editorBreadcrumbs: 'File path',
  location: { label: 'Current location' },
  sidebarSection: {
    label: 'Sidebar view',
    switch: 'Switch sidebar view',
  },
  services: 'Connected services',
  search: 'Search files and commands…',
  signInRequired: 'Sign in to use this panel.',
  keyboardShortcuts: 'Keyboard shortcuts',
  printShortcuts: 'Print',
  sessions: {
    title: 'Devices and sessions',
    description:
      'Everywhere this account is signed in. Revoking a session signs that device out; its local work is kept.',
    loading: 'Loading sessions…',
    empty: 'No active sessions — sign in on a device and it will appear here.',
    current: 'This device',
    since: 'Signed in {{date}}',
    revoke: 'Revoke session',
    revoking: 'Revoking…',
    revoked: '{{device}} signed out.',
  },
  help: {
    title: 'Help',
    subtitle: 'Tour, setup, what is new, and reporting a problem.',
    section: {
      context: 'This panel',
      tour: 'Guided tour',
      setup: 'Setup checklist',
      'whats-new': "What's new",
      docs: 'Docs',
      about: 'About',
      report: 'Report a problem',
    },
    tryIt: 'Try it',
    openSettings: 'Open Settings',
    tourPaletteTitle: 'Command palette',
    tourPaletteBody: 'Every panel, command and file is one search away.',
    tourContextTitle: 'Context menus',
    tourContextBody:
      'Right-click anything for actions on exactly that thing, including Remove and Configure.',
    tourProfilesTitle: 'Profiles',
    tourProfilesBody: 'Switch the whole look and layout; each profile keeps its own settings.',
    tourHostsTitle: 'SSH hosts',
    tourHostsBody: 'Point the workspace at your Mac, desktop or a server from the host switcher.',
    aboutBody:
      'Desktop-style workspace: panels for code, documents, sheets, media and agents, fully customisable through profiles, themes and shell layout.',
    reportBody:
      'Preview the diagnostics bundle before sharing it. Environment and surface state only — no account, paths, settings or tokens.',
    reportNote: 'What happened? What did you expect?',
    downloadDiagnostics: 'Download diagnostics',
    copyDiagnostics: 'Copy diagnostics',
    diagnosticsCopied: 'Diagnostics copied',
    exportBackup: 'Export backup',
    backupExported: 'Backup exported — {{count}} local entries, secrets excluded',
    restoreBackup: 'Restore backup',
    backupRestoreInvalid: 'That file is not a Dockflow backup — nothing was restored',
    backupRestoreConfirmTitle: 'Restore this backup?',
    backupRestoreConfirmBody:
      '{{count}} local entries from {{date}} replace the current ones, then Dockflow reloads to apply them. Secret and foreign keys in the file are refused.',
    backupRestored: 'Backup restored — {{count}} local entries',
    contextButton: 'Help for this panel',
    searchGroup: 'Help',
    contextOpen: 'Open {{surface}}',
    contextEmpty: 'Open a panel, then choose Help for this panel to see its explanation here.',
    whatsNewOpen: 'Open',
    filterPlaceholder: 'Filter by keyword, surface or date',
    filterEmpty: 'Nothing matches that filter. Try fewer words.',
    clearFilter: 'Clear filter',
    tutorialTitle: 'Panel tutorials',
    tutorialHint:
      'Open the panel, try each step there, then tick it off. Progress is saved on this device.',
    tutorialProgress: '{{done}} of {{total}} steps done',
    tutorialComplete: 'Tutorial complete',
    tutorialReset: 'Start again',
    tutorialStepDone: 'Mark step done',
    whatsNewPromptTitle: "What's new: {{count}} update(s) since your last visit",
    whatsNewPromptAction: "See what's new",
    whatsNewNew: 'New',
    aboutVersionUpdated: 'Version {{version}} · Updated {{date}}',
    context: {
      keychain: {
        title: 'Keychain vault',
        summary:
          'Passwords, passkeys, cards and notes, encrypted on this device before anything syncs.',
        point1:
          'Unlock with your vault password; auto-lock and clipboard clearing live in Settings.',
        point2:
          'Items fill into browser pages only for the site they belong to, and passkeys sign in without a password leaving the vault.',
        point3:
          'Password health flags reused or breached passwords so you can rotate the risky ones first.',
      },
      data: {
        title: 'Database',
        summary:
          'Browse and edit PostgreSQL, MySQL and SQLite — saved connections, tables and a SQL console.',
        point1:
          'The SQL console starts read-only; turning writes on asks first, and app-internal tables stay hidden until you reveal them in Settings.',
        point2:
          'Edit cells inline, insert and delete rows, and change table structure from the Structure view.',
        point3:
          "On an SSH host, a loopback connection means that host's database — switching host re-points it automatically.",
      },
      flow: {
        title: 'Diagram',
        summary: 'Draw flowcharts and diagrams visually, with Mermaid text kept in sync both ways.',
        point1:
          'Drag shapes from the palette, connect them, and edit labels inline; alignment and grouping keep large diagrams tidy.',
        point2:
          'Switch to the Mermaid view to edit as text — changes flow back to the canvas, and the canvas back to the text.',
        point3: 'Export the finished diagram as an image or as Mermaid source from the panel menu.',
      },
      settings: {
        title: 'Profiles and settings',
        summary:
          'A profile is a whole look and layout — Dockflow, VS Code, macOS, Windows, ChatGPT — with its own settings.',
        point1:
          'Switching profiles never loses tweaks: each profile remembers its own settings, theme layers and shell layout.',
        point2:
          'Stack colour, icon, layout and context-menu layers, then export the result as a profile you can share or re-import.',
        point3:
          'Right-click any shell element to remove it or configure it in place; Edit shell layout rearranges everything by dragging.',
      },
      files: {
        title: 'Files',
        summary:
          'Browse, open and organise the workspace — every file opens in the panel that edits it.',
        point1: 'Click a file to preview it; double-click or press Enter to keep it open as a tab.',
        point2:
          'Right-click for rename, move, delete and copy-path actions on exactly that file or folder.',
        point3:
          'Search filters names as you type; the omnibar searches file contents across the workspace.',
      },
      git: {
        title: 'Source Control',
        summary: 'Stage, commit and switch branches without leaving the workspace.',
        point1:
          'Stage a file or a single hunk, write a commit message, then commit — staged and unstaged changes stay separate.',
        point2:
          'Discard asks first and names the file, so uncommitted work is never lost silently.',
        point3:
          'Switch or create branches from the branch menu; a dirty tree is explained before anything moves.',
      },
      github: {
        title: 'GitHub',
        summary: 'Issues, pull requests and Actions for the connected account, beside your code.',
        point1:
          'Connect once with the device flow — no OAuth app to create — then pick a repository.',
        point2:
          'Filter issues and pull requests, save the filters you reuse, and triage from the keyboard.',
        point3: 'Open a thread to comment, review checks, or jump to the same page on github.com.',
      },
      chat: {
        title: 'Agent',
        summary:
          'Chat with a model or a coding agent that can read and change the workspace with your permission.',
        point1: 'Attach files or @-mention context so the agent sees exactly what you mean.',
        point2:
          'Permission requests name the exact action and scope before anything runs; you can remember a choice.',
        point3:
          'Rename, archive, export or branch a conversation from its menu — the original stays untouched.',
      },
      browser: {
        title: 'Browser',
        summary:
          'Browse the web in a tab, with history, bookmarks and downloads tied to your account.',
        point1: 'Type a URL or search terms in the address bar; the lock shows the site identity.',
        point2: 'Private tabs keep no history; zoom is remembered per site.',
        point3:
          'Saved logins from Keychain fill only on the site they belong to, after you confirm.',
      },
      terminal: {
        title: 'Terminal',
        summary:
          'A real shell in the workspace, with splits, profiles and scrollback that survives reload.',
        point1:
          'Open another terminal or split the current one; each keeps its own shell and folder.',
        point2:
          'Find in scrollback, click a detected link, and copy with the usual selection keys.',
        point3: 'The bell can announce in a live region, and screen-reader mode is on by default.',
      },
      document: {
        title: 'Document',
        summary: 'Write documents visually or as source, then export with the format you choose.',
        point1:
          'Styles, outline and word count stay in sync while you type; find and replace works across the document.',
        point2: 'Comments and track changes show who suggested what before you accept anything.',
        point3:
          'Export warns before a lossy conversion, so fidelity surprises happen before the file is written.',
      },
      sheet: {
        title: 'Sheet',
        summary:
          'Spreadsheets with formulas, formatting and print setup, saved with the workspace.',
        point1:
          'Type a formula starting with = and use the function hints; calculation settings live in the panel menu.',
        point2:
          'Format cells, freeze panes and filter ranges without changing the underlying values.',
        point3: 'Page setup previews fit, scale and margins before you print or export.',
      },
      appearance: {
        title: 'Appearance',
        summary: 'Theme, density, fonts and shell layout — every visual choice in one place.',
        point1:
          'Profiles bundle a whole look; switching never loses the tweaks each profile remembers.',
        point2:
          'Colour, icon and layout layers stack, so a small override never means forking a whole theme.',
        point3:
          'Changes preview live on the real shell, and contrast warnings name unreadable combinations.',
      },
      image: {
        title: 'Image',
        summary: 'Edit raster images with layers, adjustments and export presets.',
        point1: 'Adjustments preview live and stay reversible until you flatten or export.',
        point2: 'Brush, selection and retouch tools share the same size and hardness controls.',
        point3: 'Export presets remember format, size and quality per destination.',
      },
      slide: {
        title: 'Slide',
        summary: 'Build presentations with masters, layouts and speaker notes.',
        point1: 'Masters and layouts keep every slide consistent; edit once, update everywhere.',
        point2: 'Arrange, align and group shapes with the same inspector as other editors.',
        point3: 'Present from here, or export with notes and handouts.',
      },
      illustrator: {
        title: 'Vector',
        summary: 'Draw vector artwork with paths, gradients and patterns.',
        point1: 'Pen and shape tools edit real paths; nodes stay editable after transforms.',
        point2: 'Gradients, patterns and appearance stack without destroying the artwork.',
        point3: 'Export scales cleanly to SVG, PDF and raster sizes.',
      },
      problems: {
        title: 'Problems',
        summary: 'Every diagnostic from editors, builds and panels in one list.',
        point1: 'Filter by severity, source or file; counts match what each panel reports.',
        point2: 'Select a problem to jump to its location with context.',
        point3: 'Fixed problems clear themselves when the source re-checks.',
      },
      remote: {
        title: 'Remote',
        summary: 'Reach your other machines over Tailscale and SSH from the workspace.',
        point1: 'Hosts show live reachability before you connect or switch the workspace.',
        point2: 'Files, terminal and database panels follow the active host.',
        point3: 'Credentials stay in Keychain; nothing is typed into a shell by hand.',
      },
      blender: {
        title: '3D',
        summary: 'Model, sculpt and render 3D scenes in the workspace.',
        point1: 'Modes share one scene: edit, sculpt and paint see the same objects.',
        point2: 'Modifiers and materials stay non-destructive until you apply them.',
        point3: 'Render presets remember resolution, samples and output format.',
      },
      kicad: {
        title: 'PCB',
        summary: 'Design schematics and circuit boards with checks before fabrication.',
        point1: 'Schematic and board stay in sync; netlist changes surface as differences.',
        point2: 'Design-rule checks name the exact clearance or connection that fails.',
        point3: 'Export fabrication files only after checks pass or you accept the warnings.',
      },
      cad: {
        title: 'CAD',
        summary: 'Parametric mechanical design with sketches, features and drawings.',
        point1: 'Sketches drive features; editing a dimension rebuilds the part.',
        point2: 'Constraints and measurements explain themselves when a sketch conflicts.',
        point3: 'Drawings and exports derive from the same model, never a stale copy.',
      },
      music: {
        title: 'Music',
        summary: 'Play, organise and analyse your music library.',
        point1: 'Search and filters work across albums, artists and playlists.',
        point2: 'ReplayGain and analysis run in the background without blocking playback.',
        point3: 'Queue, favourites and history sync with your account.',
      },
      video: {
        title: 'Video',
        summary: 'Watch video with subtitles, chapters and watch rooms.',
        point1: 'Subtitle tracks, delay and size are remembered per title.',
        point2: 'Chapters and bookmarks jump without losing your place.',
        point3: 'Watch rooms keep everyone in sync; chat stays beside the player.',
      },
      layout: {
        title: 'Layout',
        summary: 'Arrange panels, sidebars and chrome exactly how you work.',
        point1: 'Drag panels to tile or float; arrangements save per profile.',
        point2: 'Every chrome element can move, hide or return from this editor.',
        point3: 'Previous and next arrangement step back through your history.',
      },
    },
  },
  keyboardShortcutsHint:
    'Current bindings, including your changes. Rebind any of them in Settings.',
  searchShortcuts: 'Search shortcuts…',
  shortcutCustomised: '(customised)',
  noShortcutsMatch: 'No shortcuts match your search.',
  offlineTitle: 'You are offline',
  offlineDescription:
    'Local panels, drafts and settings keep working and are saved on this device. Sync resumes automatically when you reconnect.',
  offlineDismiss: 'Dismiss offline notice',
  backOnline: 'Back online — sync resumed',
  reset: 'Reset',
  close: 'Close',
  apiStatus: 'API / database status',
  checking: 'Checking…',
  apiOffline: 'API offline — start it with `bun run server` (Postgres optional).',
  browser: {
    adBlockOn: 'ad-block on',
    back: 'Back',
    bookmark: 'Bookmark',
    bookmarkFailed: 'Bookmark failed',
    bookmarks: 'Bookmarks',
    cache: 'Cache',
    cancel: 'Cancel',
    clearData: 'Clear browsing data',
    clearDataDescription:
      'Choose what to delete. Cookies and cache are cleared in this browser; history, bookmarks, downloads and session are deleted from your account.',
    clearDataDone: 'Browsing data cleared',
    clearDataFailed: 'Could not clear browsing data',
    clearHistory: 'Clear history',
    clearHistoryDescription: 'All browsing history for your account will be deleted.',
    close: 'Close',
    cookies: 'Cookies & site data',
    copyUrl: 'Copy URL',
    devtools: 'DevTools (eruda)',
    devtoolsFailed: 'Could not start DevTools',
    downloadComplete: 'Download complete',
    downloadFailed: 'Download failed',
    downloadPage: 'Download page',
    downloads: 'Downloads',
    engineFailed: 'Browser engine failed to start',
    extension: 'extension',
    find: 'Find in page',
    findNext: 'Next',
    findNoResults: 'No results',
    findPlaceholder: 'Find in page…',
    findPrevious: 'Previous',
    forward: 'Forward',
    hideSidebar: 'Hide browser sidebar',
    history: 'History',
    home: 'Home',
    loadFailed: 'Could not load page',
    newTab: 'New tab',
    noBookmarks: 'No bookmarks yet — bookmark a page and it will appear here.',
    noDownloads: 'No downloads yet — downloaded files will appear here.',
    noHistory: 'No history yet — pages you visit will appear here.',
    privateDescription:
      'Pages in a private tab use a separate cookie jar and are not saved to history or session restore.',
    privateTab: 'Private tab',
    recent: 'Recent',
    reload: 'Reload',
    keepHistory: 'Keep history',
    removeDownload: 'Remove download',
    removeHistoryEntry: 'Remove history entry',
    removeBookmark: 'Remove bookmark',
    restore: 'Restore',
    restoreSession: 'Restore {{count}} tab(s) from your last session?',
    searchOrUrl: 'Search or enter address…',
    searchSidebar: 'Search…',
    session: 'Saved session',
    showSidebar: 'Show browser sidebar',
    stop: 'Stop',
    title: 'Browser',
    viewSource: 'View source',
    viewSourceFailed: 'Could not load page source',
    zoom: 'Zoom',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomReset: 'Reset zoom',
  },
  settingsHistory: {
    empty: 'No setting changes recorded yet. Changes you make will appear here.',
    revert: 'Revert',
    source: { preferences: 'Preferences', app: 'In the app' },
  },
  sessionExpiry: {
    expiringTitle: 'Your session ends in {{minutes}} min',
    expiredTitle: 'Your session has ended',
    description:
      'Sign in again to keep syncing — your open panels and unsaved work stay as they are.',
    signInAgain: 'Sign in again',
  },
};
