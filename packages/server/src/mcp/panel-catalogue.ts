/**
 * Server-side panel catalogue for MCP UI-intent tools. Mirrors
 * PANEL_IDS in packages/client/src/lib/layout.ts (client-only module); keep in sync
 * when panels are added.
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
  { id: 'blender', title: '3D Model' },
  { id: 'kicad', title: 'PCB' },
  { id: 'cad', title: 'CAD' },
  { id: 'music', title: 'Music' },
  { id: 'video', title: 'Video' },
  { id: 'settings', title: 'Preferences' },
  { id: 'appearance', title: 'Appearance' },
  { id: 'remote', title: 'Remote' },
  { id: 'layout', title: 'Layout' },
] as const;
