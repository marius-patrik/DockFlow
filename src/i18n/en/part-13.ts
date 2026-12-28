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
  sidebarSection: {
    label: 'Sidebar view',
    switch: 'Switch sidebar view',
  },
  services: 'Connected services',
  search: 'Search files and commands…',
  signInRequired: 'Sign in to use this panel.',
  keyboardShortcuts: 'Keyboard shortcuts',
  help: {
    title: 'Help',
    subtitle: 'Tour, setup, what is new, and reporting a problem.',
    section: {
      context: 'This panel',
      tour: 'Guided tour',
      setup: 'Setup checklist',
      'whats-new': "What's new",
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
    contextButton: 'Help for this panel',
    searchGroup: 'Help',
    contextOpen: 'Open {{surface}}',
    contextEmpty:
      'Open a panel such as Explorer, Agent, Browser, Keychain or Database, then choose Help for this panel to see its explanation here.',
    whatsNewOpen: 'Open',
    tutorialTitle: 'Panel tutorials',
    tutorialHint:
      'Open the panel, try each step there, then tick it off. Progress is saved on this device.',
    tutorialProgress: '{{done}} of {{total}} steps done',
    tutorialComplete: 'Tutorial complete',
    tutorialReset: 'Start again',
    tutorialStepDone: 'Mark step done',
    whatsNewPromptTitle: "What's new: {{count}} update(s) since your last visit",
    whatsNewPromptAction: "See what's new",
    aboutVersionUpdated: 'Version {{version}} · Updated {{date}}',
    context: {
      files: {
        title: 'Explorer',
        summary:
          'Your workspace files as a tree, with open editors, outline and timeline alongside.',
        point1:
          'Open a file to edit it; right-click for rename, move, delete and the other file actions, each with undo where it can lose work.',
        point2:
          'Drag files between folders, or use the keyboard path, and watch the drop indicator show exactly where the file will land.',
        point3:
          'Sections remember their order, expansion and scroll per workspace, so the tree is where you left it when you come back.',
      },
      git: {
        title: 'Source Control',
        summary: 'Stage, commit and sync the workspace repository without leaving Dockflow.',
        point1:
          'Stage or unstage a file or a single hunk; the lists move immediately and move back with an explanation if git refuses.',
        point2:
          'Write the commit message, then commit — smart commit stages everything first and stops if staging fails.',
        point3:
          'Branch, fetch, pull and push from the same panel; a dirty tree is explained before a branch switch can lose changes.',
      },
      chat: {
        title: 'Agent',
        summary: 'Chat with a model or run an agent session, with your workspace as context.',
        point1:
          'Attach files or mention context with @ so the answer is about your actual project, not a guess.',
        point2:
          'Permission requests name the exact action and its scope before anything runs; remember a choice only for as wide as you mean.',
        point3:
          'Search, rename, archive or export conversations, and branch from any message to try another direction without losing the original.',
      },
      browser: {
        title: 'Browser',
        summary: 'Web pages in tabs beside your work, with history, bookmarks and per-site zoom.',
        point1:
          'Type a search or an address in the address bar; the lock and site identity show where you actually are.',
        point2:
          'Find in page, bookmark or add to the reading list, and set zoom per site — it is remembered for that site only.',
        point3:
          'Private tabs are visibly different and keep no history; downloads show progress with open and reveal actions.',
      },
      terminal: {
        title: 'Terminal',
        summary: 'A real shell in a tab, with profiles, splits and searchable history.',
        point1:
          'Copy, paste, clear and find from the keyboard; links in output are clickable and the bell shows as an indicator, not just a sound.',
        point2:
          'Open more terminals or split the view; each profile carries its shell, working directory and environment.',
        point3:
          'The tab title follows the working directory, and command history search finds the command you ran earlier.',
      },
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
    noBookmarks: 'No bookmarks yet',
    noDownloads: 'No downloads yet',
    noHistory: 'No history yet',
    privateDescription:
      'Pages in a private tab use a separate cookie jar and are not saved to history or session restore.',
    privateTab: 'Private tab',
    recent: 'Recent',
    reload: 'Reload',
    remove: 'Remove',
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
};
