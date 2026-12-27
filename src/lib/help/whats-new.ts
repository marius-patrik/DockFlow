export type WhatsNewTarget =
  | { kind: 'panel'; panelId: string }
  | { kind: 'settings'; sectionId: string; fieldKey: string }
  | { kind: 'help'; section: string };

export interface WhatsNewEntry {
  date: string;
  title: string;
  surface: string;
  /** Deep link to the changed surface (UX phase 18); absent = no openable home. */
  target?: WhatsNewTarget;
}

/** Newest first. Each entry names the surface it changed (§16 P1). */
export const WHATS_NEW: WhatsNewEntry[] = [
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
    surface: 'Code panel',
    target: { kind: 'panel', panelId: 'editor' },
  },
  {
    date: '2026-12-27',
    title: 'Profiles keep their own settings; VS Code, macOS, Windows, ChatGPT looks',
    surface: 'Settings → Profiles',
    target: { kind: 'panel', panelId: 'settings' },
  },
  {
    date: '2026-12-27',
    title: 'Keyboard shortcut cheat sheet and offline banner',
    surface: 'Help menu',
    target: { kind: 'help', section: 'tour' },
  },
];
