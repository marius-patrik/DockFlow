/**
 * The canonical panel catalogue (#1730): every registered panel, in
 * palette/sidebar order, with its English title. Everything that
 * enumerates panels derives from this one definition — PANEL_IDS,
 * the MCP panel catalogue, the `general.startPanel` select options,
 * discovery surfaces — never a hand-maintained parallel list. The
 * client registry adds loaders and i18n title keys per id; titles
 * here are the English fallback those keys resolve to. Appearance
 * and the Layout editor are views of the one `settings` app
 * (settings-app.ts), not registered panels.
 */
export const PANEL_CATALOGUE = [
  { id: 'files', title: 'Explorer' },
  { id: 'git', title: 'Source Control' },
  { id: 'github', title: 'Repository' },
  { id: 'flow', title: 'Diagram' },
  { id: 'data', title: 'Database' },
  { id: 'agent', title: 'Agent' },
  { id: 'browser', title: 'Browser' },
  { id: 'keychain', title: 'Keychain' },
  { id: 'document', title: 'Document' },
  { id: 'code', title: 'Code' },
  { id: 'image', title: 'Image' },
  { id: 'slide', title: 'Slide' },
  { id: 'sheet', title: 'Sheet' },
  { id: 'illustrator', title: 'Vector' },
  { id: 'terminal', title: 'Terminal' },
  { id: 'problems', title: 'Problems' },
  { id: 'remote', title: 'Remote' },
  { id: 'blender', title: '3D Model' },
  { id: 'kicad', title: 'PCB' },
  { id: 'cad', title: 'CAD' },
  { id: 'music', title: 'Music' },
  { id: 'video', title: 'Video' },
  { id: 'darkfactory', title: 'DarkFactory' },
  { id: 'settings', title: 'Preferences' },
] as const;

/** Every registered panel id, in palette/sidebar order. */
export const PANEL_IDS = PANEL_CATALOGUE.map((panel) => panel.id);

export type PanelId = (typeof PANEL_CATALOGUE)[number]['id'];
