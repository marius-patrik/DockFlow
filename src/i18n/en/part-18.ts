export default {
  security: {
    changePassword: {
      menu: 'Change password',
      title: 'Change password',
      description:
        'Your passkeys, two-factor authentication and keychain vault keep working. This device stays signed in.',
      current: 'Current password',
      currentRequired: 'Enter your current password.',
      next: 'New password',
      sameAsCurrent: 'Choose a password different from your current one.',
      revokeOthers: 'Sign out other devices',
      revokeOthersHint:
        'Recommended: every other session ends, so the old password stops working everywhere.',
      cancel: 'Cancel',
      submit: 'Change password',
      working: 'Changing…',
      failed: 'Could not change your password. Check your current password and try again.',
      done: 'Password changed.',
      doneRevoked: 'Password changed. Other devices were signed out.',
    },
  },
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
};
