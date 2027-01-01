/**
 * Agent-closable verification harness for PLAN rows 88 + 90
 * (diagram cursors two-window verification; deep links installed-app
 * verification), runbook `.agents/requirements/cursors-deeplinks-verification.md`.
 *
 * What this proves without a live host, an installed app or a real
 * browser — through the real modules, never reimplementations:
 * - Two simulated windows on the real `BroadcastChannel` transport
 *   (`DIAGRAM_CURSOR_CHANNEL`) plus the real server relay hub: each
 *   window applies frames exactly as `DiagramCursorLayer` does
 *   (parse -> leave-filter / upsert with self + document + stale
 *   rules), so presence, position updates, colour, initials,
 *   other-document isolation, leave and stale-prune are exercised
 *   end to end at the message layer.
 * - The installed-app deep-link registration contract as shipped:
 *   `dockflow` scheme in `apps/native/tauri.conf.json` (desktop +
 *   mobile), the Tauri deep-link + single-instance plugins in
 *   `apps/native/Cargo.toml`, cold-start queue / warm emit / focus
 *   wiring in `apps/native/src/lib.rs`, and the web-client landings
 *   in `DeepLinkHost` (`?deepLink=`, `/link/…`, `/link-handler`,
 *   `web+dockflow:` registration, native queue drain).
 * - Sample links in every spelling parse to one target and take the
 *   confirmation decision the live run must observe (read runs,
 *   write confirms by default, gated always confirms).
 *
 * What it cannot prove is named in `LIVE_REMAINDER` below: the live
 * two-window run on the serving host and the installed-app /
 * live-browser run. Those are DECISIONS remainders (maintainer /
 * host ceremony), not agent-closable; the runbook gives the exact
 * steps and pass criteria.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { diagramCursorColor } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-color';
import { diagramCursorInitials } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-initials';
import { pruneDiagramCursors } from '@dockflow/plugin-diagram/functions/diagram-cursors/prune-diagram-cursors';
import { buildDockflowLink } from '../../packages/client/src/lib/deep-links/build-dockflow-link';
import { buildHttpsDockflowLink } from '../../packages/client/src/lib/deep-links/build-https-dockflow-link';
import { classifyDeepLink } from '../../packages/client/src/lib/deep-links/classify-deep-link';
import { parseDockflowLink } from '../../packages/client/src/lib/deep-links/parse-dockflow-link';
import { registerWebProtocolHandler } from '../../packages/client/src/lib/deep-links/register-web-protocol-handler';
import { resolveDeepLinkConfirmation } from '../../packages/client/src/lib/deep-links/resolve-deep-link-confirmation';
import {
  diagramCursorHandlers,
  diagramCursorRelayStats,
  diagramCursorSocketData,
} from '../../packages/server/src/diagram-cursors/relay-hub';
import {
  DIAGRAM_CURSOR_CHANNEL,
  type DiagramCursor,
} from '../../plugins/diagram/functions/diagram-cursors/diagram-cursor';
import { leaveDiagramCursorMessage } from '../../plugins/diagram/functions/diagram-cursors/leave-diagram-cursor-message';
import { parseDiagramCursorMessage } from '../../plugins/diagram/functions/diagram-cursors/parse-diagram-cursor-message';
import { upsertDiagramCursor } from '../../plugins/diagram/functions/diagram-cursors/upsert-diagram-cursor';

export interface HarnessCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface LiveRemainder {
  planRow: string;
  title: string;
  blocker: string;
  steps: string[];
}

/** The not-agent-closable remainder, named for DECISIONS (PLAN
 * section rule: a partially closable row keeps its agent part in
 * TODO with its gated remainder as a DECISIONS row naming the exact
 * blocker). The integrator owns PLAN edits; these are the rows. */
export const LIVE_REMAINDER: LiveRemainder[] = [
  {
    planRow: '88',
    title: 'Diagram cursors two-window live verification',
    blocker:
      'Not agent-closable — DECISIONS: needs the live client on the serving host, two real signed-in browser windows on the same diagram, and screenshot evidence of the rendered peer cursor (colour + label) in the maintainer view.',
    steps: [
      'Open the same diagram in two signed-in windows (second window a second account or browser profile for a distinct name/colour); move the pointer in window A.',
      'Pass: window B shows one peer cursor chip (data-testid="diagram-peer-cursor") tracking A in flow space through pan/zoom, label = name (initials with diagram.cursorLabel=initials), colour stable across moves; A never shows its own cursor.',
      'Open a different diagram in a third window and move there: no cursor appears in A/B. Close window A: its cursor leaves B promptly (pagehide leave), never a ghost beyond diagram.cursorStaleSeconds.',
      'Toggle diagram.shareCursor off in A (B stops seeing A) and diagram.realtimeCursors off in B (B renders no peers); restore both.',
    ],
  },
  {
    planRow: '90',
    title: 'Deep links installed-app and live-browser verification',
    blocker:
      'Not agent-closable — DECISIONS: needs a built/installed native app per desktop OS (agent VM has no Rust toolchain or GUI session) and a real browser protocol-handler prompt; scheme registration only exists once the OS has the installed bundle.',
    steps: [
      'Install the native build; with the app closed, open dockflow://action/ui.openPanel?panelId=appearance&tab=profiles from another app/browser. Pass: app launches (cold start), focuses, opens Appearance → Profiles & themes, no host prompt.',
      'With the app running, open the same link again. Pass: the running window focuses (single instance), no second process/window, panel opens.',
      'Open a write link (e.g. dockflow://action/ui.runCommand?commandId=…) and a gated link: confirmation sheet names the action + decoded input before anything runs; Cancel runs nothing. A keychain.* link is refused by name.',
      'Signed out, open a server-action link: held pending, executes (with confirmation) only after sign-in.',
      'Web client: accept the web+dockflow: handler registration prompt, then open a web+dockflow://action/… link from another page: this client opens on the current host and runs it. Deny/unsupported browser: the https://<host>/link/… spelling still opens the same target.',
    ],
  },
];

const STALE_MS = 5000;

interface WindowSim {
  peerId: string;
  name: string;
  visible: DiagramCursor[];
  channel: BroadcastChannel;
  sendCursor(x: number, y: number, documentKey?: string): void;
  sendLeave(): void;
  close(): void;
}

/** One simulated window: applies frames with the exact
 * `DiagramCursorLayer` rules (parse, leave removes, cursor upserts
 * with self/document/stale filtering). */
function openWindow(peerId: string, name: string, documentKey: string): WindowSim {
  const sim: WindowSim = {
    peerId,
    name,
    visible: [],
    channel: new BroadcastChannel(DIAGRAM_CURSOR_CHANNEL),
    sendCursor(x, y, doc = documentKey) {
      sim.channel.postMessage({
        kind: 'cursor',
        peerId,
        name,
        documentKey: doc,
        x,
        y,
        updatedAt: Date.now(),
      });
    },
    sendLeave() {
      sim.channel.postMessage(
        leaveDiagramCursorMessage({ peerId, name, documentKey, updatedAt: Date.now() }),
      );
    },
    close() {
      sim.channel.close();
    },
  };
  sim.channel.onmessage = (event: MessageEvent) => {
    const cursor = parseDiagramCursorMessage(event.data);
    if (!cursor) return;
    const kind = (event.data as { kind?: string }).kind === 'leave' ? 'leave' : 'cursor';
    sim.visible =
      kind === 'leave'
        ? sim.visible.filter((entry) => entry.peerId !== cursor.peerId)
        : upsertDiagramCursor(sim.visible, cursor, {
            selfPeerId: peerId,
            documentKey,
            now: Date.now(),
            staleMs: STALE_MS,
          });
  };
  return sim;
}

async function waitFor(condition: () => boolean, timeoutMs = 2000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) return true;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return condition();
}

export interface TwoWindowResult {
  checks: HarnessCheck[];
  /** Peers window A ended up rendering for window B, and vice versa,
   * captured at the presence peak (before leave/prune). */
  seenByA: DiagramCursor[];
  seenByB: DiagramCursor[];
}

export async function simulateTwoWindowCursors(): Promise<TwoWindowResult> {
  const checks: HarnessCheck[] = [];
  const check = (name: string, ok: boolean, detail = '') => checks.push({ name, ok, detail });
  const documentKey = `verify-cursors-${process.pid}-${Date.now()}`;
  const a = openWindow('peer-ada', 'Ada Lovelace', documentKey);
  const b = openWindow('peer-ben', 'Ben Bitdiddle', documentKey);
  const elsewhere = openWindow('peer-else', 'Else Where', `${documentKey}-other`);
  let seenByA: DiagramCursor[] = [];
  let seenByB: DiagramCursor[] = [];
  try {
    // Presence both ways over the real BroadcastChannel transport.
    a.sendCursor(120, 240);
    b.sendCursor(30, 40);
    const bothSeen = await waitFor(
      () =>
        a.visible.some((entry) => entry.peerId === 'peer-ben') &&
        b.visible.some((entry) => entry.peerId === 'peer-ada'),
    );
    seenByA = [...a.visible];
    seenByB = [...b.visible];
    check('two windows see each other over BroadcastChannel', bothSeen);
    const benInA = a.visible.find((entry) => entry.peerId === 'peer-ben');
    const adaInB = b.visible.find((entry) => entry.peerId === 'peer-ada');
    check(
      'peer name and flow position arrive intact',
      benInA?.name === 'Ben Bitdiddle' &&
        benInA.x === 30 &&
        benInA.y === 40 &&
        adaInB?.name === 'Ada Lovelace' &&
        adaInB.x === 120 &&
        adaInB.y === 240,
      `A sees ${JSON.stringify(benInA)}; B sees ${JSON.stringify(adaInB)}`,
    );
    check(
      'a window never renders its own cursor',
      !a.visible.some((entry) => entry.peerId === 'peer-ada') &&
        !b.visible.some((entry) => entry.peerId === 'peer-ben'),
    );
    check(
      'colour is stable per peer and initials derive from the name',
      diagramCursorColor(benInA?.peerId ?? '') === diagramCursorColor('peer-ben') &&
        /^#[0-9a-f]{6}$/.test(diagramCursorColor('peer-ben')) &&
        diagramCursorInitials(benInA?.name ?? '') === 'BB' &&
        diagramCursorInitials(adaInB?.name ?? '') === 'AL',
      `ben=${diagramCursorColor('peer-ben')} ada=${diagramCursorColor('peer-ada')}`,
    );

    // Move updates the one peer entry in place (no duplicates).
    a.sendCursor(500, 600);
    const moved = await waitFor(
      () => b.visible.find((entry) => entry.peerId === 'peer-ada')?.x === 500,
    );
    check(
      'pointer move updates the peer position without duplicating it',
      moved && b.visible.filter((entry) => entry.peerId === 'peer-ada').length === 1,
    );

    // A peer on another document never appears, even on the channel.
    elsewhere.sendCursor(1, 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    check(
      'other-document peer stays invisible in both windows',
      !a.visible.some((entry) => entry.peerId === 'peer-else') &&
        !b.visible.some((entry) => entry.peerId === 'peer-else'),
    );

    // Leave (unmount/pagehide frame) removes the peer promptly.
    a.sendLeave();
    const left = await waitFor(() => !b.visible.some((entry) => entry.peerId === 'peer-ada'));
    check('leave frame removes the peer cursor', left);

    // A peer that vanishes without leave is stale-pruned.
    const ghost: DiagramCursor = {
      peerId: 'peer-ghost',
      name: 'Ghost',
      documentKey,
      x: 0,
      y: 0,
      updatedAt: Date.now() - STALE_MS - 1,
    };
    check(
      'stale peer is pruned after the stale window',
      pruneDiagramCursors([ghost], Date.now(), STALE_MS).length === 0 &&
        upsertDiagramCursor([], ghost, {
          selfPeerId: 'peer-ben',
          documentKey,
          now: Date.now(),
          staleMs: STALE_MS,
        }).length === 0,
    );
  } finally {
    a.close();
    b.close();
    elsewhere.close();
  }

  // The same presence through the real server relay hub (cross-device
  // path): session name restamped, sender never echoed, close leaves.
  const relayDoc = `${documentKey}-relay`;
  const sentToA: string[] = [];
  const sentToB: string[] = [];
  const socketA = {
    data: diagramCursorSocketData(relayDoc, 'user-ada', 'Ada Lovelace'),
    send: (frame: string) => sentToA.push(frame),
  };
  const socketB = {
    data: diagramCursorSocketData(relayDoc, 'user-ben', 'Ben Bitdiddle'),
    send: (frame: string) => sentToB.push(frame),
  };
  diagramCursorHandlers.open(socketA);
  diagramCursorHandlers.open(socketB);
  diagramCursorHandlers.message(
    socketA,
    JSON.stringify({
      kind: 'cursor',
      peerId: 'peer-ada',
      name: 'Mallory',
      documentKey: relayDoc,
      x: 7,
      y: 8,
      updatedAt: Date.now(),
    }),
  );
  const relayed =
    sentToB.length === 1 ? parseDiagramCursorMessage(JSON.parse(sentToB[0] as string)) : null;
  check(
    'relay delivers presence to the room peer with the session name, never the sender',
    sentToA.length === 0 && relayed?.name === 'Ada Lovelace' && relayed.x === 7 && relayed.y === 8,
    `relayed=${JSON.stringify(relayed)}`,
  );
  diagramCursorHandlers.close(socketA);
  const leaveFrame =
    sentToB.length === 2 ? (JSON.parse(sentToB[1] as string) as { kind?: string }) : null;
  check('relay socket close broadcasts leave to the room', leaveFrame?.kind === 'leave');
  diagramCursorHandlers.close(socketB);
  check(
    'relay room is dropped when the last window closes',
    diagramCursorRelayStats().sockets[relayDoc] === undefined,
  );

  return { checks, seenByA, seenByB };
}

export function checkDeepLinkRegistration(root: string): HarnessCheck[] {
  const checks: HarnessCheck[] = [];
  const check = (name: string, ok: boolean, detail = '') => checks.push({ name, ok, detail });
  const read = (relative: string) => readFileSync(path.join(root, relative), 'utf8');

  const tauriConf = JSON.parse(read('apps/native/tauri.conf.json')) as {
    identifier?: string;
    plugins?: {
      'deep-link'?: {
        desktop?: { schemes?: string[] };
        mobile?: Array<{ scheme?: string[]; appLink?: boolean }>;
      };
    };
  };
  const deepLink = tauriConf.plugins?.['deep-link'];
  check(
    'native bundle registers the dockflow scheme on desktop',
    JSON.stringify(deepLink?.desktop?.schemes) === JSON.stringify(['dockflow']),
    `schemes=${JSON.stringify(deepLink?.desktop?.schemes)} identifier=${tauriConf.identifier}`,
  );
  check(
    'native bundle registers the dockflow scheme on mobile',
    (deepLink?.mobile ?? []).some(
      (entry) => JSON.stringify(entry.scheme) === JSON.stringify(['dockflow']),
    ),
    `mobile=${JSON.stringify(deepLink?.mobile)}`,
  );

  const cargo = read('apps/native/Cargo.toml');
  check(
    'native plugins: deep-link + single-instance deep-link routing are dependencies',
    /^tauri-plugin-deep-link\s*=/m.test(cargo) &&
      /tauri-plugin-single-instance\s*=\s*\{[^}]*features\s*=\s*\[[^\]]*"deep-link"/.test(cargo),
  );

  const libRs = read('apps/native/src/lib.rs');
  const nativeWiring: Array<[string, string]> = [
    ['cold-start link queued via get_current', 'get_current()'],
    ['warm links received via on_open_url', 'on_open_url'],
    ['pending queue drained by the frontend command', 'take_pending_deep_links'],
    ['warm links emitted to the webview', 'app.emit("dockflow:deep-link"'],
    ['opening a link shows and focuses the window', 'set_focus()'],
    [
      'single-instance routes second launches to the running window',
      'tauri_plugin_single_instance::init',
    ],
  ];
  for (const [name, token] of nativeWiring) {
    check(`native wiring: ${name}`, libRs.includes(token), token);
  }

  const host = read('packages/client/src/components/DeepLinkHost.tsx');
  const hostLandings: Array<[string, string]> = [
    ['web handler landing ?deepLink= unwrapped', "get('deepLink')"],
    ['https /link/… landing executed', "startsWith('/link/')"],
    ['/link-handler fallback landing executed', "'/link-handler'"],
    ['web+dockflow: handler registered against current origin', 'registerWebProtocolHandler('],
    ['native pending queue drained on mount', "invoke<string[]>('take_pending_deep_links')"],
    ['native warm-link event listened to', "listen<string>('dockflow:deep-link'"],
    ['address bar stripped after a landing', 'history.replaceState'],
  ];
  for (const [name, token] of hostLandings) {
    check(`web host landing: ${name}`, host.includes(token), token);
  }

  // Every spelling of one target parses to the same action + input,
  // which is what the installed-app and browser runs must observe.
  const input = { panelId: 'appearance', tab: 'profiles' };
  const scheme = parseDockflowLink(buildDockflowLink('ui.openPanel', input));
  const web = parseDockflowLink(
    buildDockflowLink('ui.openPanel', input).replace('dockflow:', 'web+dockflow:'),
  );
  const https = parseDockflowLink(
    buildHttpsDockflowLink('https://host.example:8443', 'ui.openPanel', input),
  );
  check(
    'dockflow://, web+dockflow:// and https /link/ spellings resolve to one target',
    scheme.path === 'ui.openPanel' &&
      JSON.stringify(scheme.input) === JSON.stringify(input) &&
      web.path === scheme.path &&
      JSON.stringify(web.input) === JSON.stringify(input) &&
      https.path === scheme.path &&
      JSON.stringify(https.input) === JSON.stringify(input) &&
      https.form === 'https',
    `scheme=${JSON.stringify(scheme)} https=${JSON.stringify(https)}`,
  );

  const registrations: Array<[string, string]> = [];
  const status = registerWebProtocolHandler(
    { registerProtocolHandler: (schemeName, url) => registrations.push([schemeName, url]) },
    'https://host.example:8443/some/path',
  );
  check(
    'web handler registers web+dockflow against the current origin only',
    status === 'registered' &&
      JSON.stringify(registrations) ===
        JSON.stringify([['web+dockflow', 'https://host.example:8443/?deepLink=%s']]),
    JSON.stringify(registrations),
  );
  check(
    'unsupported browser leaves the https spelling as the named fallback',
    registerWebProtocolHandler({}, 'https://host.example') === 'unsupported' &&
      https.form === 'https',
  );

  // The confirmation behaviour the live run observes per link class.
  const decision = (linkPath: string, confirmWrites = true) =>
    resolveDeepLinkConfirmation(classifyDeepLink(linkPath), confirmWrites);
  check(
    'read link runs immediately, write link confirms by default, gated always confirms',
    decision('ui.openPanel') === 'run' &&
      decision('music.setPlaylistTracks') === 'confirm' &&
      decision('music.setPlaylistTracks', false) === 'run' &&
      decision('documents.deleteDocument', false) === 'confirm-gated',
  );
  let secretRefused = false;
  try {
    parseDockflowLink('dockflow://action/keychain.getSecret');
  } catch {
    secretRefused = true;
  }
  check('secret-prefix link is refused at parse, before any execution', secretRefused);

  return checks;
}

export async function runCursorsDeeplinksHarness(
  root: string,
): Promise<{ checks: HarnessCheck[]; twoWindow: TwoWindowResult }> {
  const twoWindow = await simulateTwoWindowCursors();
  const checks = [...twoWindow.checks, ...checkDeepLinkRegistration(root)];
  return { checks, twoWindow };
}
