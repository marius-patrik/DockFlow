import { PANEL_IDS, type PanelId } from '../../packages/lib/src/panel-ids';

/**
 * Every implemented panel the signed-in e2e flow opens and probes.
 * Ids derive from PANEL_IDS in packages/lib/src/panel-ids.ts, so a new
 * panel cannot skip signed-in verification: the title/probe records
 * below are total over PanelId and fail typecheck until the new panel
 * gets both. Titles are the English panel/button names a user clicks.
 * `probe` is text the panel's own host must contain — the shell,
 * sidebar and tab strip carry every panel title, so body text alone
 * never proves a panel rendered (see `panelRenderVerdict`).
 */
export interface E2ePanel {
  id: PanelId;
  title: string;
  probe: string;
}

const PANEL_TITLES: Record<PanelId, string> = {
  files: 'Explorer',
  git: 'Source Control',
  github: 'Repository',
  flow: 'Diagram',
  data: 'Database',
  agent: 'Agent',
  browser: 'Browser',
  keychain: 'Keychain',
  document: 'Document',
  code: 'Code',
  image: 'Image',
  slide: 'Slide',
  sheet: 'Sheet',
  illustrator: 'Vector',
  terminal: 'Terminal',
  problems: 'Problems',
  remote: 'Remote',
  blender: '3D',
  kicad: 'PCB',
  cad: 'CAD',
  music: 'Music',
  video: 'Video',
  settings: 'Preferences',
  layout: 'Layout',
  appearance: 'Appearance',
};

const PANEL_PROBES: Record<PanelId, string> = {
  files: 'package.json',
  git: 'Source Control',
  github: 'Repository',
  flow: 'Diagram',
  data: 'Database',
  agent: 'Agent',
  browser: 'Browser',
  keychain: 'Keychain',
  document: 'Document',
  code: 'Code',
  image: 'Image',
  slide: 'Slide',
  sheet: 'Sheet',
  illustrator: 'Vector',
  terminal: 'Terminal',
  problems: 'problems',
  remote: 'Remote',
  blender: '3D',
  kicad: 'PCB',
  cad: 'CAD',
  music: 'Music',
  video: 'Video',
  // Preferences/Appearance probes are nav labels only that surface owns
  // (settings-surface partition), so a blank panel or the wrong surface
  // cannot pass on the panel title alone (TODO rows 6-7).
  settings: 'Keybindings',
  layout: 'Layout',
  appearance: 'Profiles & themes',
};

export const E2E_PANELS: E2ePanel[] = PANEL_IDS.map((id) => ({
  id,
  title: PANEL_TITLES[id],
  probe: PANEL_PROBES[id],
}));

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
