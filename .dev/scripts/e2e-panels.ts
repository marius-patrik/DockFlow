/**
 * Every implemented panel the signed-in e2e flow opens and probes.
 * Ids mirror PANEL_IDS in packages/lib/src/panel-ids.ts (unit test
 * enforces the two lists match, so a new panel cannot skip signed-in
 * verification); titles are the English panel/button names a user
 * clicks. `probe` is text the panel's own host must contain — the
 * shell, sidebar and tab strip carry every panel title, so body text
 * alone never proves a panel rendered (see `panelRenderVerdict`).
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
  { id: 'problems', title: 'Problems', probe: 'problems' },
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

/** DOM facts the e2e flow collects for one panel host. */
export interface PanelRenderFacts {
  /** `[data-panel-id]` host exists with a visible, non-zero box. */
  hostVisible: boolean;
  /** The panel's tab is the selected tab in its group. */
  tabSelected: boolean;
  /** The host still shows the lazy-chunk loading fallback. */
  loading: boolean;
  /** The host contains the panel's probe text. */
  probeInHost: boolean;
  /** The host shows an error boundary / unknown-panel fallback. */
  errorFallback: boolean;
  /** Sized content elements (text, canvas, controls) inside the host. */
  contentElements: number;
}

/**
 * A panel counts as rendered only when its own host is visible, its
 * tab is selected, the loading and error fallbacks are gone, and
 * real content mounted inside the host — proven by the probe text
 * inside the host (not merely somewhere in the shell, where the
 * sidebar and tab strip carry every title) or, for canvas-style
 * panels whose surface carries no title text, a substantial set of
 * sized content elements. A blank, loading, errored or wrong panel
 * fails instead of passing on its title in the sidebar.
 */
export function panelRenderVerdict(facts: PanelRenderFacts): boolean {
  return (
    facts.hostVisible &&
    facts.tabSelected &&
    !facts.loading &&
    !facts.errorFallback &&
    facts.contentElements > 0 &&
    (facts.probeInHost || facts.contentElements >= 5)
  );
}
