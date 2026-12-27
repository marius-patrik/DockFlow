export interface WhatsNewEntry {
  date: string;
  title: string;
  surface: string;
}

/** Newest first. Each entry names the surface it changed (§16 P1). */
export const WHATS_NEW: WhatsNewEntry[] = [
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
];
