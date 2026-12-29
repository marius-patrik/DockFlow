/**
 * Safe-click classification for the automated client smoke
 * (.dev/scripts/client-smoke.ts). The owner should only hand-test what needs
 * his judgement; "click everything and see if it throws" is this
 * machine's job. A control is clicked only when it is labelled,
 * enabled, visible, not a submit, and its label carries no
 * destructive / outward / data-creating / workspace-mutating verb:
 * anything that changes persisted workspace, document, account or
 * playback state, runs work, or reaches outside the client is
 * skipped, however reversible it looks. View-only controls (open,
 * show/hide, expand, preview, search, sort, refresh, zoom, toggle a
 * view) stay clickable. Everything skipped is reported with the
 * reason, never silently ignored.
 */
export interface SmokeControl {
  label: string;
  type?: string;
  disabled?: boolean;
  visible?: boolean;
  smokeOptOut?: boolean;
  /** Where the control lives: inside a panel, in the global toolbar
   * (per-panel actions), or shell chrome shared by every panel. */
  scope?: 'panel' | 'toolbar' | 'shell';
  panelId?: string;
}

/**
 * Dedupe key across the whole smoke run: shell chrome is clicked
 * once, not once per panel (24 panels re-clicking the same titlebar
 * /statusbar buttons was the smoke's growth path past its CI cap);
 * panel controls dedupe per panel, toolbar actions per active panel
 * because the same label is a different action there.
 */
export function smokeControlKey(control: SmokeControl, panelTitle: string): string {
  if (control.scope === 'panel') return `panel:${control.panelId ?? panelTitle}:${control.label}`;
  if (control.scope === 'toolbar') return `toolbar:${panelTitle}:${control.label}`;
  return `shell:${control.label}`;
}

/** Panel controls first, then toolbar actions, shell last: the
 * per-panel click cap spends on the panel under test. Stable. */
export function orderSmokeControls<T extends SmokeControl>(controls: T[]): T[] {
  const rank = (c: SmokeControl) => (c.scope === 'panel' ? 0 : c.scope === 'toolbar' ? 1 : 2);
  return [...controls].sort((a, b) => rank(a) - rank(b));
}

export type SmokeDecision = { click: true } | { click: false; reason: string };

const UNSAFE_VERBS = [
  // Destructive / irreversible.
  'delete',
  'remove',
  'trash',
  'discard',
  'abandon',
  'reset',
  'revoke',
  'erase',
  'destroy',
  'drop',
  'terminate',
  'kill',
  'shutdown',
  'reboot',
  'restart',
  'uninstall',
  'disconnect',
  'forget',
  'clear',
  'wipe',
  'purge',
  'prune',
  'clean',
  'truncate',
  'vacuum',
  'overwrite',
  'unbind',
  'bind',
  'eject',
  'unmount',
  'mount',
  // Creating / writing workspace or document data.
  'create',
  'new',
  'add',
  'insert',
  'append',
  'prepend',
  'duplicate',
  'clone',
  'fork',
  'copy',
  'paste',
  'cut',
  'rename',
  'move',
  'edit',
  'replace',
  'format',
  'convert',
  'transform',
  'migrate',
  'write',
  'save',
  'apply',
  'use',
  'set',
  'change',
  'update',
  'choose',
  'browse',
  'load',
  'place',
  'swap',
  'extract',
  'compress',
  'decompress',
  'seed',
  'populate',
  'recalculate',
  'calculate',
  'increase',
  'decrease',
  'accept',
  'dismiss',
  // Content transforms and arrangement.
  'crop',
  'trim',
  'split',
  'group',
  'ungroup',
  'align',
  'distribute',
  'arrange',
  'flatten',
  'invert',
  'rotate',
  'flip',
  'mirror',
  'scale',
  'resize',
  'refine',
  'resample',
  'rasterise',
  'rasterize',
  'route',
  'bring',
  'raise',
  'lower',
  'promote',
  'stack',
  // Persisted state toggles: workspace, profile, theme, membership.
  'switch',
  'pin',
  'unpin',
  'lock',
  'unlock',
  'enable',
  'disable',
  'activate',
  'deactivate',
  'archive',
  'unarchive',
  'star',
  'unstar',
  'bookmark',
  'favourite',
  'favorite',
  'follow',
  'unfollow',
  'subscribe',
  'unsubscribe',
  'like',
  'unlike',
  'vote',
  'mark',
  'mute',
  'unmute',
  'block',
  'unblock',
  'ban',
  'unban',
  // Running work, playback, outward reach.
  'run',
  'execute',
  'launch',
  'start',
  'stop',
  'pause',
  'resume',
  'suspend',
  'play',
  'seek',
  'skip',
  'shuffle',
  'repeat',
  'record',
  'capture',
  'snapshot',
  'generate',
  'regenerate',
  'build',
  'render',
  'compile',
  'test',
  'debug',
  'simulate',
  'bake',
  'solve',
  'optimise',
  'optimize',
  'repair',
  'fix',
  'process',
  'trigger',
  'invoke',
  'ask',
  'translate',
  'transcribe',
  'scan',
  'ping',
  'probe',
  'check',
  'retry',
  'try again',
  'connect',
  'reconnect',
  'attach',
  'detach',
  'assign',
  'unassign',
  'schedule',
  'pair',
  'unpair',
  'print',
  'post',
  'send',
  'submit',
  'publish',
  'deploy',
  'release',
  'call',
  'backup',
  'restore',
  'recover',
  'rollback',
  'encrypt',
  'decrypt',
  // Account, session, consent, money.
  'sign',
  'log ?in',
  'log ?out',
  'register',
  'enroll',
  'enrol',
  'verify',
  'authorize',
  'authorise',
  'authenticate',
  'grant',
  'allow',
  'deny',
  'consent',
  'decline',
  'approve',
  'reject',
  'report',
  'confirm',
  'cancel',
  'abort',
  'finish',
  'complete',
  'done',
  'join',
  'leave',
  'invite',
  'share',
  'pay',
  'buy',
  'purchase',
  'donate',
  'claim',
  'redeem',
  'checkout',
  'transfer',
  'close',
  // Files, packages, git remotes and history.
  'export',
  'download',
  'upload',
  'import',
  'install',
  'upgrade',
  'downgrade',
  'fetch',
  'pull',
  'push',
  'sync',
  'commit',
  'stash',
  'stage',
  'unstage',
  'amend',
  'merge',
  'rebase',
  'squash',
  'cherry-pick',
  'revert',
  'undo',
  'redo',
];
const UNSAFE = new RegExp(`\\b(${UNSAFE_VERBS.join('|')})\\b`, 'i');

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
