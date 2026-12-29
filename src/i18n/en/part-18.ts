export default {
  trust: {
    permission: {
      clipboard: {
        why: 'Paste and copy between Dockflow and other apps.',
        scope: 'Only when you copy or paste.',
        revoke: 'Revoke in your browser site settings.',
      },
      notifications: {
        why: 'Tell you when a task finishes.',
        scope: 'Only notifications you enable.',
        revoke: 'Turn off in Preferences or browser site settings.',
      },
      camera: {
        why: 'Show your camera in this tab.',
        scope: 'Only this tab, while it is open.',
        revoke: 'Stop sharing or revoke in browser site settings.',
      },
      microphone: {
        why: 'Hear you for voice input in this tab.',
        scope: 'Only this tab, while recording.',
        revoke: 'Stop recording or revoke in browser site settings.',
      },
      'agent-files': {
        why: 'Let the agent read and edit files you choose.',
        scope: 'Only the folders you grant.',
        revoke: 'Revoke the grant in Agent settings.',
      },
      'agent-terminal': {
        why: 'Let the agent run commands you approve.',
        scope: 'Only approved commands in your workspace.',
        revoke: 'Revoke the grant in Agent settings.',
      },
    },
    data: {
      account: {
        label: 'Account data',
        scope: 'Your account, settings and workspace data on this server.',
      },
      history: {
        label: 'History',
        scope: 'Recent files, searches and panel history on this device.',
      },
      clipboard: {
        label: 'Clipboard',
        scope: 'Clipboard entries Dockflow stored on this device.',
      },
      cache: {
        label: 'Cache',
        scope: 'Cached panel data and previews on this device.',
      },
      settings: {
        label: 'Settings',
        scope: 'Preferences, profiles and keybindings for your account.',
      },
    },
    indicator: {
      privateTab: 'Private tab',
      vaultUnlocked: 'Vault unlocked',
      agentRunning: 'Agent running',
      syncPaused: 'Sync paused',
    },
  },
  languageMenu: {
    label: 'Language',
    reportIssue: 'Report a translation issue',
    contribute: 'Contribute translations',
  },
  diagramPanel: {
    templateGallery: 'Template gallery',
    templateGalleryHint: 'Preview a template, pick a style preset, then create the diagram.',
    searchTemplates: 'Search templates…',
    noTemplatesMatch: 'No templates match your search.',
    useTemplate: 'Use template',
    nodesEdges: '{{nodes}} nodes · {{edges}} edges · {{direction}}',
    blankCanvas: 'Blank canvas',
    stylePreset: 'Style preset',
    presetTheme: 'Theme',
    presetOcean: 'Ocean',
    presetForest: 'Forest',
    presetSunset: 'Sunset',
    presetMono: 'Mono',
    presetBlueprint: 'Blueprint',
    presetIsDefault: 'Default for new diagrams (Preferences → Diagram)',
    comments: 'Comments',
    addComment: 'Add comment',
    commentPlaceholder: 'Write a comment…',
    wholeDiagram: 'Whole diagram',
    commentOn: 'Comment on',
    resolved: 'Resolved',
    resolve: 'Resolve',
    reopen: 'Reopen',
    deleteComment: 'Delete comment',
    showResolved: 'Show resolved',
    noComments: 'No comments yet. Add the first one below.',
    commentRequired: 'Write a comment first.',
  },
};
