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
 *
 * Declared effect beats label guessing: a control that knows its
 * own effect declares it at the definition site with
 * `data-smoke="safe"` (view-only; clicked even when its label
 * carries an unsafe verb) or `data-smoke="skip"` (never clicked).
 * The verb list is only the fallback for undeclared controls;
 * retiring it needs every control bound to a declared effect,
 * which is a maintainer programme decision (issue #1730), not a
 * silent coverage cut.
 */
export interface SmokeControl {
  label: string;
  type?: string;
  disabled?: boolean;
  visible?: boolean;
  smokeOptOut?: boolean;
  /** Effect declared at the control's definition site
   * (`data-smoke="safe" | "skip"`); overrides label verbs. */
  smokeEffect?: 'safe' | 'skip';
  /** Where the control lives: inside a panel, in the global toolbar
   * (per-panel actions), or shell chrome shared by every panel. */
  scope?: 'panel' | 'toolbar' | 'shell';
  panelId?: string;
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

export const UNSAFE = new RegExp(`\\b(${UNSAFE_VERBS.join('|')})\\b`, 'i');

/** Console/page noise that is not a Dockflow defect. */
export const IGNORED_ERROR =
  /ResizeObserver loop|Failed to load resource.*favicon|\[HMR\]|\[vite\]|rsbuild.*hmr|extension|ERR_BLOCKED_BY_CLIENT/i;

export interface SmokeBlocker {
  where: string;
  kind:
    | 'console'
    | 'warning'
    | 'page'
    | 'rejection'
    | 'network'
    | 'trpc'
    | 'panel'
    | 'menu'
    | 'sign-in';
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
