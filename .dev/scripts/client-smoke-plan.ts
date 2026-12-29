/**
 * Safe-click classification for the automated client smoke
 * (.dev/scripts/client-smoke.ts). The owner should only hand-test what needs
 * his judgement; "click everything and see if it throws" is this
 * machine's job. A control is clicked only when it is labelled,
 * enabled, visible, not a submit, and its label carries no
 * destructive / outward / data-creating verb. Everything else is
 * reported as skipped with the reason, never silently ignored.
 */
export interface SmokeControl {
  label: string;
  type?: string;
  disabled?: boolean;
  visible?: boolean;
  smokeOptOut?: boolean;
}

export type SmokeDecision = { click: true } | { click: false; reason: string };

const UNSAFE =
  /\b(delete|remove|trash|discard|reset|revoke|sign out|log ?out|uninstall|disconnect|forget|erase|destroy|drop|terminate|kill|shutdown|restart|publish|deploy|send|submit|save|apply|confirm|pay|buy|checkout|transfer|invite|share|export|download|upload|import|create|new|add|close|stop|clear|wipe|purge|archive|block|ban|report|approve|reject|merge|revert|undo|redo|record|call|join|leave|install|update now|upgrade|downgrade|fetch|pull|push|sync|commit|stash|stage|amend)\b/i;

export function classifySmokeControl(control: SmokeControl): SmokeDecision {
  const label = control.label.trim();
  if (control.smokeOptOut) return { click: false, reason: 'data-smoke="skip" opt-out' };
  if (control.visible === false) return { click: false, reason: 'not visible' };
  if (control.disabled) return { click: false, reason: 'disabled' };
  if (control.type === 'submit') return { click: false, reason: 'submit button' };
  if (!label) return { click: false, reason: 'unlabelled control' };
  const unsafe = label.match(UNSAFE)?.[0];
  if (unsafe) return { click: false, reason: `unsafe verb "${unsafe.toLowerCase()}"` };
  return { click: true };
}

/** Console/page noise that is not a Dockflow defect. */
const IGNORED_ERROR =
  /ResizeObserver loop|Failed to load resource.*favicon|\[HMR\]|\[vite\]|rsbuild.*hmr|extension|ERR_BLOCKED_BY_CLIENT/i;

export function isSmokeBlockerError(text: string): boolean {
  return !IGNORED_ERROR.test(text);
}

/**
 * Network failures that count as blockers: same-origin API/app
 * responses at 400+ and failed requests, minus aborts (navigation /
 * HMR churn) and the signed-out session probe.
 */
export function isSmokeBlockerResponse(url: string, status: number, origin: string): boolean {
  if (status < 400) return false;
  if (!url.startsWith(origin)) return false;
  // Auth attempt outcomes are judged by the sign-in verdict itself;
  // counting their 4xx again would triple-report one blocker.
  if (url.includes('/api/auth/')) return false;
  if (url.endsWith('/favicon.ico')) return false;
  return true;
}

export function isSmokeBlockerRequestFailure(
  url: string,
  failure: string,
  origin: string,
): boolean {
  if (!url.startsWith(origin)) return false;
  if (/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT|NS_BINDING_ABORTED/i.test(failure)) return false;
  return true;
}

export interface SmokeBlocker {
  where: string;
  kind: 'console' | 'page' | 'network' | 'panel' | 'menu' | 'sign-in';
  detail: string;
}

export interface SmokeReport {
  url: string;
  signedIn: boolean;
  panelsChecked: string[];
  panelsFailed: string[];
  menusOpened: string[];
  menuItemsSeen: number;
  buttonsClicked: number;
  buttonsSkipped: Record<string, number>;
  blockers: SmokeBlocker[];
}

/** Dedupe identical blockers (same surface + detail) keeping first. */
export function dedupeBlockers(blockers: SmokeBlocker[]): SmokeBlocker[] {
  const seen = new Set<string>();
  return blockers.filter((blocker) => {
    const key = `${blocker.where}\n${blocker.kind}\n${blocker.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function smokeVerdict(report: SmokeReport): { ok: boolean; summary: string } {
  const blockers = dedupeBlockers(report.blockers);
  const ok = blockers.length === 0 && report.signedIn;
  const summary =
    `client-smoke: ${report.panelsChecked.length} panels, ` +
    `${report.menusOpened.length} menus (${report.menuItemsSeen} items), ` +
    `${report.buttonsClicked} buttons clicked, ` +
    `${Object.values(report.buttonsSkipped).reduce((a, b) => a + b, 0)} skipped, ` +
    `${blockers.length} blockers`;
  return { ok, summary };
}
