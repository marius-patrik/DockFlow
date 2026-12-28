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
    contextButton: 'Help for this panel',
    searchGroup: 'Help',
    contextOpen: 'Open {{surface}}',
    contextEmpty:
      'Open Keychain, Database, Diagram or Settings, then choose Help for this panel to see its explanation here.',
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
      git: {
        title: 'Source Control',
        summary: 'Stage, commit and sync the workspace repository without leaving Dockflow.',
        point1:
          'Stage files or single hunks, then commit; the list moves as you click and explains itself if git refuses.',
        point2:
          'Branches, history and stashes live in the same panel, and conflicts open in the merge editor.',
        point3:
          'Sync pulls and pushes in one action; a diverged branch explains the choice instead of failing silently.',
      },
      terminal: {
        title: 'Terminal',
        summary: 'A real shell in a panel, on this machine or on the connected SSH host.',
        point1:
          'Each tab is its own session; splitting keeps long-running commands visible beside your work.',
        point2: 'Find searches the scrollback, and links in output open in the Browser panel.',
        point3:
          'Switching host re-points new terminals at that machine; running sessions keep their original host.',
      },
      browser: {
        title: 'Browser',
        summary: 'Web pages in tabs beside your work, with history, bookmarks and downloads.',
        point1:
          'The address bar searches history and bookmarks as you type; selecting a result reopens that page.',
        point2: 'Keychain offers the login for the site you are on and fills it only there.',
        point3: 'Private tabs keep no history, and per-site zoom is remembered for each site.',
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
      files: {
        title: 'Explorer',
        summary: 'Your workspace files as a tree, with search, outline and timeline beside them.',
        point1:
          'Open a file to edit it in a tab; right-click for rename, duplicate, delete and reveal actions.',
        point2:
          'Search finds text across the workspace, and replace previews every change before it applies.',
        point3: 'Drag sections to reorder them; expansion and scroll are remembered per workspace.',
      },
      chat: {
        title: 'Agent',
        summary:
          'Conversations with your agents, with workspace context attached when you want it.',
        point1:
          'Mention files or panels to attach context; chips show exactly what the agent can see.',
        point2:
          'Permission requests name the tool and wait for your choice; nothing runs unapproved.',
        point3:
          'Branch a conversation from any message, archive finished ones, and export the transcript.',
      },
      document: {
        title: 'Document',
        summary:
          'Rich documents with styles, comments and tracked changes, saved with the workspace.',
        point1:
          'Styles keep headings and body consistent; changing a style updates every paragraph using it.',
        point2:
          'Comments and suggestions live beside the text and resolve without losing the discussion.',
        point3: 'Export to PDF or Word from the File menu when the document leaves Dockflow.',
      },
      sheet: {
        title: 'Sheet',
        summary: 'Spreadsheets with formulas, charts and print setup, recalculated as you type.',
        point1:
          'Formulas recalculate live; errors name the cell and the cause instead of showing a bare code.',
        point2:
          'Freeze panes, filters and conditional formats keep large tables readable while you scroll.',
        point3:
          'Page setup controls fit, margins and print area, and the preview matches the printed page.',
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
