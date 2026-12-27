/**
 * Server-side panel catalogue for MCP UI-intent tools. Mirrors
 * PANEL_IDS in src/lib/layout.ts (client-only module); keep in sync
 * when panels are added.
 */
export const PANEL_CATALOGUE = [
  { id: 'files', title: 'Files' },
  { id: 'git', title: 'Source Control' },
  { id: 'github', title: 'GitHub' },
  { id: 'editor', title: 'Code' },
  { id: 'flow', title: 'Diagram' },
  { id: 'data', title: 'Database' },
  { id: 'chat', title: 'Chat' },
  { id: 'browser', title: 'Browser' },
  { id: 'keychain', title: 'Keychain' },
  { id: 'document', title: 'Document' },
  { id: 'image', title: 'Image' },
  { id: 'illustrator', title: 'Illustrator' },
  { id: 'terminal', title: 'Terminal' },
  { id: 'blender', title: 'Blender' },
  { id: 'kicad', title: 'KiCad' },
  { id: 'cad', title: 'CAD' },
  { id: 'settings', title: 'Settings' },
] as const;
