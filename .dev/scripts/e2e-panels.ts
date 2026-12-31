/**
 * Every implemented panel the signed-in e2e flow opens and probes.
 * Ids mirror PANEL_IDS in packages/lib/src/panel-ids.ts (unit test
 * enforces the two lists match, so a new panel cannot skip signed-in
 * verification); titles are the English panel/button names a user
 * clicks. `probe` is body text proving the panel rendered.
 */
export interface E2ePanel {
  id: string;
  title: string;
  probe: string;
}

export const E2E_PANELS: E2ePanel[] = [
  { id: 'files', title: 'Explorer', probe: 'package.json' },
  { id: 'git', title: 'Source Control', probe: 'Source Control' },
  { id: 'github', title: 'Repository', probe: 'Repository' },
  { id: 'flow', title: 'Diagram', probe: 'Diagram' },
  { id: 'data', title: 'Database', probe: 'Database' },
  { id: 'agent', title: 'Agent', probe: 'Agent' },
  { id: 'browser', title: 'Browser', probe: 'Browser' },
  { id: 'keychain', title: 'Keychain', probe: 'Keychain' },
  { id: 'document', title: 'Document', probe: 'Document' },
  { id: 'code', title: 'Code', probe: 'Code' },
  { id: 'image', title: 'Image', probe: 'Image' },
  { id: 'slide', title: 'Slide', probe: 'Slide' },
  { id: 'sheet', title: 'Sheet', probe: 'Sheet' },
  { id: 'illustrator', title: 'Vector', probe: 'Vector' },
  { id: 'terminal', title: 'Terminal', probe: 'Terminal' },
  { id: 'problems', title: 'Problems', probe: 'Problems' },
  { id: 'remote', title: 'Remote', probe: 'Remote' },
  { id: 'blender', title: '3D', probe: '3D' },
  { id: 'kicad', title: 'PCB', probe: 'PCB' },
  { id: 'cad', title: 'CAD', probe: 'CAD' },
  { id: 'music', title: 'Music', probe: 'Music' },
  { id: 'video', title: 'Video', probe: 'Video' },
  // Preferences/Appearance probes are nav labels only that surface owns
  // (settings-surface partition), so a blank panel or the wrong surface
  // cannot pass on the panel title alone (TODO rows 6-7).
  { id: 'settings', title: 'Preferences', probe: 'Keybindings' },
  { id: 'layout', title: 'Layout', probe: 'Layout' },
  { id: 'appearance', title: 'Appearance', probe: 'Profiles & themes' },
];
