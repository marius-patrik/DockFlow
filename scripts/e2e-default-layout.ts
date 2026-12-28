/**
 * Default-layout verification for the signed-in e2e flow (TODO row 5).
 *
 * The flow snapshots the shell as a user sees it on first sign-in —
 * titlebar, statusbar, omnibar, sidebar toggle, decorative chevrons —
 * then toggles the sidebar and clicks a chevron. This verdict turns
 * that snapshot into named pass/fail checks: every aspect of the
 * default layout the client promises is asserted positively, and a
 * broken aspect is named so the FAIL line explains itself.
 */
export interface DefaultLayoutSnapshot {
  /** Titlebar chrome is mounted and visible. */
  titlebarVisible: boolean;
  /** Statusbar chrome is mounted and visible. */
  statusbarVisible: boolean;
  /** Omnibar shell element is mounted and visible. */
  omnibarVisible: boolean;
  /** Sidebar toggle label before toggling ("Show sidebar"/"Hide sidebar"). */
  sidebarLabelBefore: string;
  /** Sidebar toggle label after one toggle click. */
  sidebarLabelAfterToggle: string;
  /** A decorative chevron is present in the default layout. */
  chevronPresent: boolean;
  /** Sidebar toggle label after clicking the chevron. */
  sidebarLabelAfterChevron: string;
}

export interface DefaultLayoutVerdict {
  ok: boolean;
  /** Names of the aspects that hold, in check order. */
  passed: string[];
  /** Names of the aspects that broke, in check order. */
  failed: string[];
}

const SHOW = 'Show sidebar';
const HIDE = 'Hide sidebar';

export function defaultLayoutVerdict(snapshot: DefaultLayoutSnapshot): DefaultLayoutVerdict {
  const checks: Array<[string, boolean]> = [
    ['titlebar visible', snapshot.titlebarVisible],
    ['statusbar visible', snapshot.statusbarVisible],
    ['omnibar visible', snapshot.omnibarVisible],
    [
      'sidebar toggle labelled',
      snapshot.sidebarLabelBefore === SHOW || snapshot.sidebarLabelBefore === HIDE,
    ],
    [
      'sidebar toggle flips state',
      (snapshot.sidebarLabelBefore === SHOW && snapshot.sidebarLabelAfterToggle === HIDE) ||
        (snapshot.sidebarLabelBefore === HIDE && snapshot.sidebarLabelAfterToggle === SHOW),
    ],
    ['decorative chevron present', snapshot.chevronPresent],
    [
      'chevron leaves sidebar state alone',
      snapshot.sidebarLabelAfterChevron === snapshot.sidebarLabelAfterToggle,
    ],
  ];
  const passed = checks.filter(([, ok]) => ok).map(([name]) => name);
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  return { ok: failed.length === 0, passed, failed };
}
