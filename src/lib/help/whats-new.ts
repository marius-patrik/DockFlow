export interface WhatsNewEntry {
  date: string;
  title: string;
  surface: string;
}

/** Newest first. Each entry names the surface it changed (§16 P1). */
export const WHATS_NEW: WhatsNewEntry[] = [
  {
    date: '2026-12-27',
    title: 'Cast to DLNA TVs and share your library over DLNA, with Chromecast/AirPlay pickers',
    surface: 'Video panel → Cast & DLNA',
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
];
