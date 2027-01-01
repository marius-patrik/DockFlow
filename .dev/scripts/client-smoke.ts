/**
 * Automated client smoke: `bun run test:smoke` (also run by
 * `bun run verify` headless shard, so CI gates on it).
 *
 * The owner hand-tests only what needs their judgement. This clicks
 * everything else: signs in with the fixed test account, opens every
 * menubar menu, opens every registered panel (.dev/scripts/e2e-panels.ts,
 * kept in sync with PANEL_IDS by unit test), and safe-clicks every
 * labelled enabled button in each panel (classification in
 * .dev/scripts/client-smoke-plan.ts — destructive/outward/submit controls
 * are skipped with the reason counted). Console errors, page errors
 * and same-origin network failures are blockers, attributed to the
 * panel/menu/button that produced them.
 *
 * Target: DOCKFLOW_URL (default http://127.0.0.1:5173/). Desktop:
 * DOCKFLOW_URL=https://host.example.ts.net:8443/ bun run test:smoke
 * (extra Chrome args via DOCKFLOW_CHROME_ARGS, report JSON via
 * DOCKFLOW_SMOKE_REPORT). Test account only, never a real user's.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseNotExercised } from './case-not-exercised';
import { classifySmokeControl } from './classify-smoke-control';
import type { SmokeBlocker, SmokeControl, SmokeReport } from './client-smoke-plan';
import { dedupeBlockers } from './dedupe-blockers';
import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';
import { E2E_PANELS } from './e2e-panels';
import { isSmokeBlockerConsole } from './is-smoke-blocker-console';
import { isSmokeBlockerError } from './is-smoke-blocker-error';
import { isSmokeBlockerRequestFailure } from './is-smoke-blocker-request-failure';
import { isSmokeBlockerResponse } from './is-smoke-blocker-response';
import { isTrpcUrl } from './is-trpc-url';
import { orderSmokeControls } from './order-smoke-controls';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';
import { smokeControlKey } from './smoke-control-key';
import { SMOKE_REJECTION_INIT_SCRIPT } from './smoke-rejection-init-script';
import { smokeVerdict } from './smoke-verdict';
import { trpcErrorFromPayload } from './trpc-error-from-payload';

const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
const origin = new URL(url).origin;
const pwtest = pwtestDir();
const chrome = resolveChromeBin();
const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
// No per-panel cap by default: panels shard across CI jobs, and a cap
// silently leaves controls unclicked. Env override remains for local runs.
const maxButtons = Number(process.env.DOCKFLOW_SMOKE_MAX_BUTTONS_PER_PANEL ?? Infinity);
// CI shards panels across parallel jobs: DOCKFLOW_SMOKE_SHARD=i/n
// checks panels i, i+n, ... and menus only on shard 0. Unset = all.
const smokeShard = (() => {
  const m = /^(\d+)\/(\d+)$/.exec(process.env.DOCKFLOW_SMOKE_SHARD ?? '');
  return m ? { index: Number(m[1]), count: Number(m[2]) } : null;
})();
const settleMs = Number(process.env.DOCKFLOW_SMOKE_SETTLE_MS ?? 300);

if (!chrome || !existsSync(playwrightEntry)) {
  console.error(`client-smoke: playwright-core/chrome not found under ${pwtest}`);
  process.exit(2);
}

// playwright-core is an external test tool, not a repo dependency.
// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;

const report: SmokeReport = {
  url,
  signedIn: false,
  panelsChecked: [],
  panelsFailed: [],
  menusOpened: [],
  menuItemsSeen: 0,
  buttonsClicked: 0,
  buttonsSkipped: {},
  blockers: [],
};
let where = 'shell';
const block = (kind: SmokeBlocker['kind'], detail: string) =>
  report.blockers.push({ where, kind, detail: detail.slice(0, 300) });
// Elapsed-time stamps on progress lines: a verify timeout kill must
// be distinguishable from a hang on one button.
const smokeStartedAt = Date.now();
const elapsed = () => `${((Date.now() - smokeStartedAt) / 1000).toFixed(1)}s`;

// Semicolon-separated: Chrome args themselves contain spaces
// (e.g. --host-resolver-rules=MAP host 127.0.0.1 for the desktop tunnel).
const extraArgs = (process.env.DOCKFLOW_CHROME_ARGS ?? '')
  .split(';')
  .map((a) => a.trim())
  .filter(Boolean);
// Proxy env in the launch environment breaks playwright-core's
// driver handshake on this VM; the browser must reach the target
// directly (desktop via tunnel, CI/local via loopback).
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/proxy/i.test(key)),
);
const browser = await chromium.launch({
  executablePath: chrome,
  env: cleanEnv,
  args: ['--no-sandbox', ...extraArgs],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    ignoreHTTPSErrors: true,
  });
  page.setDefaultTimeout(30_000);
  await page.addInitScript(SMOKE_REJECTION_INIT_SCRIPT);
  let inFlight = 0;
  // Every response URL, per context, so deterministic cases can
  // assert their defect class was actually exercised, not assumed —
  // and, for layout concurrency, exercised in each context, not
  // merely twice in one of them.
  const seenResponses: string[] = [];
  const seenResponses2: string[] = [];
  const countIn = (urls: string[], needle: string) =>
    urls.filter((u) => {
      try {
        return decodeURIComponent(u).includes(needle);
      } catch {
        return u.includes(needle);
      }
    }).length;
  const seenCount = (needle: string) => countIn(seenResponses, needle);
  const seenCount2 = (needle: string) => countIn(seenResponses2, needle);
  let lastRequestStartedAt = 0;
  page.on('request', () => {
    inFlight++;
    lastRequestStartedAt = Date.now();
  });
  page.on('requestfinished', () => {
    inFlight = Math.max(0, inFlight - 1);
  });
  page.on('pageerror', (error: Error) => {
    if (isSmokeBlockerError(String(error))) block('page', String(error));
  });
  page.on('console', (message: { type: () => string; text: () => string }) => {
    if (isSmokeBlockerConsole(message.type(), message.text()))
      block(message.type() === 'warning' ? 'warning' : 'console', message.text());
  });
  page.on(
    'response',
    (response: { url: () => string; status: () => number; text: () => Promise<string> }) => {
      seenResponses.push(response.url());
      if (isSmokeBlockerResponse(response.url(), response.status(), origin))
        block('network', `${response.status()} ${response.url().slice(origin.length)}`);
      // tRPC errors can ride inside HTTP 200 payloads; inspect bodies.
      if (response.status() < 400 && isTrpcUrl(response.url())) {
        const at = where;
        void response
          .text()
          .then((body) => {
            const error = trpcErrorFromPayload(body);
            if (error)
              report.blockers.push({ where: at, kind: 'trpc', detail: error.slice(0, 300) });
          })
          .catch(() => undefined);
      }
    },
  );
  page.on(
    'requestfailed',
    (request: { url: () => string; failure: () => { errorText: string } | null }) => {
      const failure = request.failure()?.errorText ?? 'failed';
      inFlight = Math.max(0, inFlight - 1);
      if (isSmokeBlockerRequestFailure(request.url(), failure, origin))
        block('network', `${failure} ${request.url().slice(origin.length)}`);
    },
  );
  page.on('dialog', (dialog: { dismiss: () => Promise<void> }) => dialog.dismiss());

  const bodyText = () => page.evaluate(() => document.body?.textContent ?? '').catch(() => '');
  // Async-aware settle: wait until no requests are in flight for a
  // quiet window (pending mutations included, they are requests),
  // bounded so a long-poll cannot hang the gate. Replaces fixed
  // 300ms sleeps that let late errors land unattributed or unseen.
  const drainRejections = async () => {
    const rejections = await page
      .evaluate(() => {
        const w = window as unknown as { __dockflowSmokeRejections?: string[] };
        const drained = w.__dockflowSmokeRejections ?? [];
        w.__dockflowSmokeRejections = [];
        return drained;
      })
      .catch(() => [] as string[]);
    for (const rejection of rejections) block('rejection', rejection);
  };
  const settle = async (quietMs = settleMs, capMs = 10_000) => {
    const started = Date.now();
    let quietSince = inFlight === 0 ? Date.now() : 0;
    while (Date.now() - started < capMs) {
      if (inFlight === 0) {
        if (!quietSince) quietSince = Date.now();
        if (Date.now() - quietSince >= quietMs) break;
      } else {
        quietSince = 0;
        // A long-lived request (stream/long-poll) never drains, so
        // inFlight never reaches 0 and every click paid the full cap
        // (CAD shard: 142 buttons x 10s > 1200s budget). Once no new
        // request has started for the quiet window, the click's own
        // work has either finished or is that long-lived request;
        // blocker handlers still record its late errors.
        if (Date.now() - started >= quietMs && Date.now() - lastRequestStartedAt >= quietMs) break;
      }
      await page.waitForTimeout(50);
    }
    await drainRejections();
  };
  const domClick = (locator: ReturnType<typeof page.locator>) =>
    locator.evaluate((element: HTMLElement) => element.click()).catch(() => undefined);
  const escapeOverlays = async () => {
    await page.keyboard.press('Escape').catch(() => undefined);
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape').catch(() => undefined);
    await page
      .locator('[data-base-ui-inert]')
      .first()
      .waitFor({ state: 'detached', timeout: 1_500 })
      .catch(() => undefined);
  };
  const dismissServerDialog = async () => {
    const button = page.locator('button', { hasText: 'Continue without a server' }).first();
    if ((await button.count().catch(() => 0)) > 0) {
      await domClick(button);
      await page.waitForTimeout(500);
    }
  };

  const gotoOk = await page
    .goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 })
    .then(() => true)
    .catch((error: Error) => {
      block('panel', `could not load ${url}: ${String(error).slice(0, 200)}`);
      return false;
    });
  if (!gotoOk) throw new Error('client-smoke: target unreachable, see blockers');
  await page.waitForTimeout(3_000);
  await dismissServerDialog();
  if (!(await bodyText()).includes('Dockflow')) block('panel', 'shell did not render Dockflow');

  // --- Sign in with the fixed test account (create on first run) ---------
  where = 'sign-in';
  // Exact text only: the statusbar's "sign in for git" also contains
  // "Sign in" (case-insensitive substring) and opens the branch menu,
  // not the auth dialog — matching it made every CI smoke run click
  // the statusbar four times and report "auth dialog did not open"
  // while the real account button sat in the collapsed sidebar
  // (same trap e2e-flow.ts already guards against).
  const signInButtons = page.locator('button', { hasText: /^Sign in$/ });
  const visibleSignInButton = async () => {
    for (let i = 0; i < (await signInButtons.count().catch(() => 0)); i++) {
      if (
        await signInButtons
          .nth(i)
          .isVisible()
          .catch(() => false)
      )
        return signInButtons.nth(i);
    }
    return undefined;
  };
  // Expand the sidebar when the default layout collapsed it, as a user
  // would to reach the account Sign in button; retry the expand until
  // the button is actually visible.
  for (let attempt = 0; attempt < 4 && !(await visibleSignInButton()); attempt++) {
    const showSidebar = page.getByRole('button', { name: 'Show sidebar', exact: true }).first();
    if ((await showSidebar.count().catch(() => 0)) === 0) break;
    await domClick(showSidebar);
    await page.waitForTimeout(1_200);
  }
  if (await visibleSignInButton()) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const signInButton = await visibleSignInButton();
      if (!signInButton) break;
      await domClick(signInButton);
      const opened = await page
        .locator('#auth-email')
        .waitFor({ timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      if (opened) break;
      if (attempt === 3) block('sign-in', 'auth dialog did not open');
    }
    if (
      await page
        .locator('#auth-email')
        .isVisible()
        .catch(() => false)
    ) {
      await page.locator('#auth-email').fill(E2E_EMAIL);
      await page.locator('#auth-password').fill(E2E_PASSWORD);
      await page.locator('#auth-password').press('Enter');
      await page
        .locator('#auth-email')
        .waitFor({ state: 'hidden', timeout: 20_000 })
        .catch(() => undefined);
      if (
        await page
          .locator('#auth-email')
          .isVisible()
          .catch(() => false)
      ) {
        await domClick(
          page.locator('[role="dialog"] button', { hasText: 'Create account' }).last(),
        );
        await page.waitForTimeout(800);
        const name = page.locator('#auth-name');
        if (await name.isVisible().catch(() => false)) await name.fill('E2E Test');
        await page.locator('#auth-email').fill(E2E_EMAIL);
        await page.locator('#auth-password').fill(E2E_PASSWORD);
        await domClick(page.locator('form:has(#auth-email) button[type="submit"]').first());
        await page
          .locator('#auth-email')
          .waitFor({ state: 'hidden', timeout: 30_000 })
          .catch(() => undefined);
      }
    }
  }
  await dismissServerDialog();
  let visibleSignIn = false;
  for (let i = 0; i < (await signInButtons.count().catch(() => 0)); i++) {
    if (
      await signInButtons
        .nth(i)
        .isVisible()
        .catch(() => false)
    )
      visibleSignIn = true;
  }
  report.signedIn = !visibleSignIn;
  if (!report.signedIn)
    block(
      'sign-in',
      'test account could not sign in (on the desktop owner server signup is closed; ' +
        'seed the test account or rely on CI where it is seeded)',
    );
  console.log(`client-smoke: signedIn=${report.signedIn} at ${elapsed()}`);

  // --- Every menubar menu opens, items enumerated -------------------------
  const menuTriggers = page.locator('[data-slot="menubar-trigger"]');
  const triggerCount =
    smokeShard && smokeShard.index !== 0 ? 0 : await menuTriggers.count().catch(() => 0);
  for (let i = 0; i < triggerCount; i++) {
    const trigger = menuTriggers.nth(i);
    if (
      !(await trigger.isVisible().catch(() => false)) ||
      !(await trigger.isEnabled().catch(() => false))
    )
      continue;
    const label =
      (await trigger.getAttribute('aria-label').catch(() => null)) ??
      (await trigger.innerText().catch(() => '')).trim() ??
      `menu-${i}`;
    where = `menu:${label || i}`;
    await trigger.click({ timeout: 10_000 }).catch(() => undefined);
    await page.waitForTimeout(700);
    const items = await page
      .evaluate(() =>
        [...document.querySelectorAll('[role="menuitem"],[data-slot="menubar-item"]')]
          .filter((el) => (el as HTMLElement).offsetParent !== null)
          .map((el) => el.textContent?.trim() ?? '')
          .filter(Boolean),
      )
      .catch(() => [] as string[]);
    if (items.length === 0) block('menu', `menu "${label}" opened with no items`);
    else {
      report.menusOpened.push(label || `menu-${i}`);
      report.menuItemsSeen += items.length;
    }
    await escapeOverlays();
  }
  console.log(
    `client-smoke: menus=${report.menusOpened.join(',')} items=${report.menuItemsSeen} at ${elapsed()}`,
  );

  // --- Panels + safe-click every labelled button --------------------------
  // Unpinned panels have no sidebar button: open through the command
  // palette (Ctrl+K, "Open <panel>", Enter) exactly as e2e-flow does —
  // the View > Panels hover submenu does not open reliably headless,
  // which left 12 panels unprobed on CI run 52462029866 while the
  // e2e tour opened every one. The probe must still render.
  async function openPanel(title: string, probe: string, reloadRetry = true): Promise<boolean> {
    for (let attempt = 0; attempt < 4; attempt++) {
      let button = page.getByRole('button', { name: title, exact: true }).first();
      if ((await button.count().catch(() => 0)) === 0)
        button = page.locator(`button[aria-label="${title}"]`).first();
      if ((await button.count().catch(() => 0)) > 0) await domClick(button);
      else {
        const show = page.getByRole('button', { name: 'Show sidebar', exact: true }).first();
        if ((await show.count().catch(() => 0)) > 0) {
          await domClick(show);
          await page.waitForTimeout(1_000);
          continue;
        }
        await page.keyboard.press('Control+k').catch(() => undefined);
        const paletteInput = page.locator('[data-slot="command-input"]').first();
        const paletteReady = await paletteInput
          .waitFor({ state: 'visible', timeout: 30_000 })
          .then(() => true)
          .catch(() => false);
        if (paletteReady) {
          await paletteInput.fill(`Open ${title}`).catch(() => undefined);
          await page.waitForTimeout(1_200);
          const option = page
            .locator('[cmdk-item], [role="option"]', { hasText: `Open ${title}` })
            .first();
          if ((await option.count().catch(() => 0)) > 0)
            await option.click({ timeout: 10_000 }).catch(() => undefined);
          else await page.keyboard.press('Enter').catch(() => undefined);
          await page.waitForTimeout(800);
          await page.keyboard.press('Escape').catch(() => undefined);
        }
      }
      for (let waited = 0; waited <= 10_000; waited += 500) {
        const found = await page
          .evaluate((text: string) => document.body?.textContent?.includes(text) ?? false, probe)
          .catch(() => false);
        if (found) return true;
        await page.waitForTimeout(500);
      }
    }
    if ((await bodyText()).includes(probe)) return true;
    if (!reloadRetry) return false;
    // Button-clicking earlier panels can leave the shell in a state
    // where the next panel will not open (modal residue, layout
    // edits): one reload + retry, as a user would, before failing.
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await page.waitForTimeout(3_000);
    await dismissServerDialog();
    return openPanel(title, probe, false);
  }

  const panelTitles = new Set(E2E_PANELS.map((panel) => panel.title));
  const seenControls = new Set<string>();
  async function safeClickButtons(panelTitle: string, panelId?: string) {
    const controls = await page
      .evaluate(() =>
        [...document.querySelectorAll('button')]
          .filter((el) => {
            const button = el as HTMLButtonElement;
            if (button.closest('[data-slot="menubar"]')) return false;
            if (button.closest('[role="menu"],[role="dialog"]')) return false;
            return button.offsetParent !== null;
          })
          .map((el) => {
            const button = el as HTMLButtonElement;
            const panel = button.closest<HTMLElement>('[data-panel-id]');
            // Sidebar file tree is the Explorer surface in shell
            // chrome, not shell chrome itself: scope it to the
            // files panel so other shards do not re-open every file.
            const fileTree = !panel && button.closest('[data-shell-element="file-tree"]');
            const scope =
              panel || fileTree
                ? ('panel' as const)
                : button.closest('[data-shell-element="toolbar-actions"]')
                  ? ('toolbar' as const)
                  : ('shell' as const);
            return {
              label: (
                button.getAttribute('aria-label') ??
                button.getAttribute('title') ??
                button.textContent ??
                ''
              )
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 80),
              type: button.type,
              disabled: button.disabled || button.getAttribute('aria-disabled') === 'true',
              visible: true,
              smokeOptOut: button.dataset.smoke === 'skip',
              ...(button.dataset.smoke === 'safe' || button.dataset.smoke === 'skip'
                ? { smokeEffect: button.dataset.smoke }
                : {}),
              scope,
              ...(panel?.dataset.panelId
                ? { panelId: panel.dataset.panelId }
                : fileTree
                  ? { panelId: 'files' }
                  : {}),
            };
          }),
      )
      .catch(() => []);
    let clickedHere = 0;
    // Only the panel under test plus shell/toolbar: other mounted
    // panels (Explorer sidebar, editor tabs opened by earlier clicks)
    // are clicked in their own panel pass/shard. Clicking them here
    // re-opened hundreds of files per shard and blew the smoke cap.
    const scoped = controls.filter(
      (control: SmokeControl) => control.scope !== 'panel' || control.panelId === panelId,
    );
    for (const control of orderSmokeControls(scoped)) {
      if (clickedHere >= maxButtons) break;
      if (panelTitles.has(control.label)) continue;
      if (['Show sidebar', 'Hide sidebar', 'Account', 'Sign in', 'Menu'].includes(control.label))
        continue;
      const key = smokeControlKey(control, panelTitle);
      if (seenControls.has(key)) continue;
      seenControls.add(key);
      const decision = classifySmokeControl(control);
      if (!decision.click) {
        report.buttonsSkipped[decision.reason] = (report.buttonsSkipped[decision.reason] ?? 0) + 1;
        continue;
      }
      where = `panel:${panelTitle} button:${control.label}`;
      const clickStartedAt = Date.now();
      const clicked = await page
        .evaluate(
          (want: { label: string; scope: string; panelId: string }) => {
            const target = [...document.querySelectorAll('button')].find((el) => {
              const button = el as HTMLButtonElement;
              const text = (
                button.getAttribute('aria-label') ??
                button.getAttribute('title') ??
                button.textContent ??
                ''
              )
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 80);
              if (text !== want.label) return false;
              const panel = button.closest<HTMLElement>('[data-panel-id]');
              const fileTree = !panel && button.closest('[data-shell-element="file-tree"]');
              const scope =
                panel || fileTree
                  ? 'panel'
                  : button.closest('[data-shell-element="toolbar-actions"]')
                    ? 'toolbar'
                    : 'shell';
              if (scope !== want.scope) return false;
              const panelId = panel?.dataset.panelId ?? (fileTree ? 'files' : undefined);
              if (want.scope === 'panel' && panelId !== want.panelId) return false;
              return (
                button.offsetParent !== null &&
                !button.disabled &&
                !button.closest('[data-slot="menubar"]')
              );
            }) as HTMLButtonElement | undefined;
            if (!target) return false;
            target.click();
            return true;
          },
          {
            label: control.label,
            scope: control.scope ?? 'shell',
            panelId: control.panelId ?? '',
          },
        )
        .catch(() => false);
      if (!clicked) continue;
      report.buttonsClicked++;
      clickedHere++;
      await settle();
      // Close whatever the click opened; never confirm a dialog.
      const overlayOpen = await page
        .evaluate(() =>
          [...document.querySelectorAll('[role="dialog"],[role="menu"]')].some(
            (el) => (el as HTMLElement).offsetParent !== null,
          ),
        )
        .catch(() => false);
      if (overlayOpen) await escapeOverlays();
      const clickMs = Date.now() - clickStartedAt;
      if (clickMs > 5_000)
        console.log(
          `client-smoke: slow button panel:${panelTitle} "${control.label}" ` +
            `${(clickMs / 1000).toFixed(1)}s at ${elapsed()}`,
        );
      if (!page.url().startsWith(origin)) {
        block('network', `button navigated away to ${page.url()}`);
        await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
        await page.waitForTimeout(2_000);
        await dismissServerDialog();
        break;
      }
    }
    return clickedHere;
  }

  if (report.signedIn) {
    const showSidebar = page.getByRole('button', { name: 'Show sidebar', exact: true }).first();
    if ((await showSidebar.count().catch(() => 0)) > 0) {
      await domClick(showSidebar);
      await page.waitForTimeout(1_000);
    }
    for (const [panelIndex, panel] of E2E_PANELS.entries()) {
      if (smokeShard && panelIndex % smokeShard.count !== smokeShard.index) continue;
      const panelStarted = Date.now();
      where = `panel:${panel.title}`;
      const opened = await openPanel(panel.title, panel.probe);
      if (!opened) {
        report.panelsFailed.push(panel.title);
        block('panel', `panel ${panel.title} did not render probe "${panel.probe}"`);
        console.log(`client-smoke: panel ${panel.title} FAILED to open`);
        continue;
      }
      report.panelsChecked.push(panel.title);
      const clicked = await safeClickButtons(panel.title, panel.id);
      console.log(
        `client-smoke: panel ${panel.title} ok, ${clicked} buttons clicked, ` +
          `${((Date.now() - panelStarted) / 1000).toFixed(1)}s`,
      );
      where = `panel:${panel.title}`;
      await escapeOverlays();
    }
    // --- Deterministic error cases (shard 0 only) ---------------------
    // Every case asserts it exercised its defect class; a case that
    // cannot find its surface blocks instead of passing silently.
    if (!smokeShard || smokeShard.index === 0) {
      const assertExercised = (caseName: string, exercised: boolean) => {
        const detail = caseNotExercised(caseName, exercised);
        if (detail) block('panel', detail);
        return exercised;
      };

      // Secret/binary prefetch: expand the seeded fixture in Explorer
      // and dwell on its rows (intent prefetch fires on hover). The
      // secret-named file must not be listed at all, and no files.read
      // may be issued for it or for the binary file.
      where = 'case:fixture-prefetch';
      await openPanel('Explorer', 'package.json');
      // The panel tour safe-clicks Explorer's own toggles before this
      // case: view mode ends on Columns (no tree rows in the DOM) and
      // hidden files end off (the fixture is a dot-directory). The
      // case depends on tree view + hidden shown, so restore both —
      // a deterministic case must not inherit tour-mutated state.
      for (const label of ['Tree view', 'Show hidden files']) {
        const toggle = page.locator(`button[aria-label="${label}"]`).first();
        if ((await toggle.count().catch(() => 0)) > 0) await domClick(toggle);
      }
      await settle(200, 5_000);
      const fixtureRow = page.locator('[data-explorer-path=".e2e-fixture"]').first();
      await fixtureRow.waitFor({ state: 'visible', timeout: 30_000 }).catch(() => undefined);
      if ((await fixtureRow.count().catch(() => 0)) === 0) {
        const rows = await page
          .evaluate(() =>
            [...document.querySelectorAll('[data-explorer-path]')]
              .slice(0, 20)
              .map((el) => el.getAttribute('data-explorer-path')),
          )
          .catch(() => [] as (string | null)[]);
        console.log(`client-smoke: fixture row absent; explorer rows=${JSON.stringify(rows)}`);
      }
      // Explorer rows are virtualized and re-render under the tour;
      // a plain hover can time out on actionability even though the
      // row is listed. Scroll, force-hover, then dispatch the same
      // mouseover React's intent-prefetch handler listens for — the
      // assert still requires a hover to have been exercised.
      const hoverRow = async (row: typeof fixtureRow) => {
        if (
          await row
            .hover({ timeout: 5_000 })
            .then(() => true)
            .catch(() => false)
        )
          return true;
        await row.scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => undefined);
        if (
          await row
            .hover({ timeout: 5_000, force: true })
            .then(() => true)
            .catch(() => false)
        )
          return true;
        return row
          .evaluate((el: HTMLElement) => {
            el.scrollIntoView({ block: 'center' });
            for (const type of ['mouseover', 'mouseenter', 'mousemove'])
              el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
            return true;
          })
          .catch(() => false);
      };
      if (assertExercised('fixture-prefetch', (await fixtureRow.count().catch(() => 0)) > 0)) {
        const fixtureHovered = await hoverRow(fixtureRow);
        assertExercised('fixture-prefetch fixture row hovered', fixtureHovered);
        await page.waitForTimeout(400);
        // Ensure expanded, never blind-toggle: the panel tour clicks
        // Explorer rows, so the fixture may already be open and a
        // twistie click would collapse it (binary row then absent).
        // aria-expanded is the row's own state; click only while
        // closed, bounded, re-checking after each click.
        const binaryRow = page.locator('[data-explorer-path=".e2e-fixture/binary.bin"]').first();
        for (let attempt = 0; attempt < 3; attempt++) {
          const expanded = await fixtureRow.getAttribute('aria-expanded').catch(() => null);
          if (expanded === 'true') break;
          if (attempt === 0) {
            await fixtureRow
              .evaluate((el: HTMLElement) =>
                (el.querySelector('span') as HTMLElement | null)?.click(),
              )
              .catch(() => undefined);
          } else {
            // Twistie click did not expand; the whole row is the
            // collapsible trigger in single-click expand mode.
            await domClick(fixtureRow).catch(() => undefined);
          }
          await settle(200, 5_000);
          if ((await binaryRow.count().catch(() => 0)) > 0) break;
        }
        await settle(200, 5_000);
        const secretRow = page
          .locator('[data-explorer-path=".e2e-fixture/.credentials_rsaparams"]')
          .first();
        await binaryRow.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => undefined);
        if ((await binaryRow.count().catch(() => 0)) === 0) {
          const diag = await page
            .evaluate(() => ({
              expanded: document
                .querySelector('[data-explorer-path=".e2e-fixture"]')
                ?.getAttribute('aria-expanded'),
              children: [...document.querySelectorAll('[data-explorer-path]')]
                .map((el) => el.getAttribute('data-explorer-path'))
                .filter((p) => p?.startsWith('.e2e-fixture')),
            }))
            .catch(() => null);
          console.log(`client-smoke: binary row absent; fixture diag=${JSON.stringify(diag)}`);
        }
        assertExercised(
          'fixture-prefetch binary row listed',
          (await binaryRow.count().catch(() => 0)) > 0,
        );
        if ((await secretRow.count().catch(() => 0)) > 0)
          block('panel', 'secret-named fixture file is listed in Explorer');
        const binaryHovered = await hoverRow(binaryRow);
        assertExercised('fixture-prefetch binary row hovered', binaryHovered);
        await page.waitForTimeout(600);
        await settle();
        if (seenCount('.credentials_rsaparams') > 0)
          block('network', 'files.read issued for secret-named fixture file');
        if (seenCount('binary.bin') > 0)
          block('network', 'files.read issued for binary fixture file on hover');
      }
      console.log(`client-smoke: fixture-prefetch case done at ${elapsed()}`);

      // Monaco disposal race: open the seeded tracked-file diff in
      // Source Control (asserting a Monaco editor mounted and a git
      // diff/status request ran — the git-400 class), then switch
      // panels rapidly and repeatedly; any page error blocks.
      where = 'case:monaco-diff-switch';
      // Snapshot before opening Source Control: a git request from an
      // earlier panel must not satisfy this case's git-400 assertion.
      const gitBefore = seenCount('git.');
      await openPanel('Source Control', 'Source Control');
      await settle(200, 5_000);
      // Status may be cached from before the fixture seed landed in
      // an earlier panel; refresh so the seeded change is listed.
      const refresh = page.locator('button[aria-label="Refresh source control"]').first();
      if ((await refresh.count().catch(() => 0)) > 0) await domClick(refresh);
      await settle(200, 5_000);
      const changedFile = page
        .locator('button, [role="button"]', { hasText: /\.gitignore|changed\.txt/ })
        .first();
      await changedFile.waitFor({ state: 'visible', timeout: 30_000 }).catch(() => undefined);
      if ((await changedFile.count().catch(() => 0)) === 0) {
        const excerpt = await page
          .evaluate(() => {
            const text = document.body?.textContent ?? '';
            const at = text.indexOf('Source Control');
            return text.slice(Math.max(0, at), at + 600).replace(/\s+/g, ' ');
          })
          .catch(() => '');
        console.log(`client-smoke: changed file absent; panel text=${JSON.stringify(excerpt)}`);
      }
      if (
        assertExercised(
          'monaco-diff-switch changed file listed',
          (await changedFile.count().catch(() => 0)) > 0,
        )
      ) {
        await domClick(changedFile);
        const monaco = page.locator('.monaco-diff-editor, .monaco-editor').first();
        const mounted = await monaco
          .waitFor({ state: 'visible', timeout: 15_000 })
          .then(() => true)
          .catch(() => false);
        assertExercised('monaco-diff-switch editor mounted', mounted);
        await settle(200, 5_000);
      }
      console.log(
        `client-smoke: monaco-diff-switch git requests in case=${seenCount('git.') - gitBefore}`,
      );
      assertExercised('git status/diff request', seenCount('git.') > gitBefore);
      for (let i = 0; i < 5; i++) {
        await openPanel('Explorer', 'package.json', false);
        await openPanel('Source Control', 'Source Control', false);
      }
      await settle();
      console.log(`client-smoke: monaco-diff-switch case done at ${elapsed()}`);

      // Layout concurrency: two signed-in contexts switch panels at
      // the same time — panel switches persist via layouts.save
      // (sidebar toggle is cookie-only and never saves a layout).
      // Assert layouts.save actually ran in both contexts; no 409 or
      // console/network/tRPC/rejection blocker may surface in either.
      where = 'case:layout-concurrency';
      try {
        // The tour leaves the first page in mutated shell state
        // (hidden sidebar, modal residue, extra tabs) where an
        // activity-bar click may land on a same-labelled control
        // that persists nothing — CI shard 0/6 saw layouts.save
        // first=0 second=3, the fresh second context saving fine.
        // Reload so both contexts start from the same fresh shell;
        // the save snapshot below is taken after the reload settles,
        // so a reload flush never counts as the exercised save.
        // One reload retry, as openPanel does: after the diff-switch
        // tour the dev server can starve a single reload past 60s on
        // a loaded shard; the layouts.save asserts below are unchanged.
        await page
          .reload({ waitUntil: 'domcontentloaded', timeout: 60_000 })
          .catch(() => page.reload({ waitUntil: 'domcontentloaded', timeout: 60_000 }));
        await page.waitForTimeout(3_000);
        await dismissServerDialog();
        await settle();
        const state = await page.context().storageState();
        const second = await browser.newContext({ storageState: state, ignoreHTTPSErrors: true });
        const page2 = await second.newPage();
        await page2.addInitScript(SMOKE_REJECTION_INIT_SCRIPT);
        page2.on('pageerror', (error: Error) => {
          if (isSmokeBlockerError(String(error))) block('page', String(error));
        });
        page2.on('console', (message: { type: () => string; text: () => string }) => {
          if (isSmokeBlockerConsole(message.type(), message.text()))
            block(message.type() === 'warning' ? 'warning' : 'console', message.text());
        });
        page2.on(
          'response',
          (response: { url: () => string; status: () => number; text: () => Promise<string> }) => {
            seenResponses2.push(response.url());
            if (isSmokeBlockerResponse(response.url(), response.status(), origin))
              block('network', `${response.status()} ${response.url().slice(origin.length)}`);
            if (response.status() < 400 && isTrpcUrl(response.url())) {
              const at = where;
              void response
                .text()
                .then((body) => {
                  const error = trpcErrorFromPayload(body);
                  if (error)
                    report.blockers.push({ where: at, kind: 'trpc', detail: error.slice(0, 300) });
                })
                .catch(() => undefined);
            }
          },
        );
        await page2.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        await page2.waitForTimeout(3_000);
        // Same locator order as openPanel: the accessible-name match
        // is the activity-bar button; a bare aria-label match can be
        // an earlier same-labelled control in tour-opened tabs that
        // switches nothing. If neither exists the sidebar is hidden:
        // show it and retry once.
        const switchPanel = async (target: typeof page, title: string) => {
          for (let attempt = 0; attempt < 2; attempt++) {
            let button = target.getByRole('button', { name: title, exact: true }).first();
            if ((await button.count().catch(() => 0)) === 0)
              button = target.locator(`button[aria-label="${title}"]`).first();
            if ((await button.count().catch(() => 0)) > 0) {
              await domClick(button);
              return;
            }
            const show = target.getByRole('button', { name: 'Show sidebar', exact: true }).first();
            if ((await show.count().catch(() => 0)) === 0) return;
            await domClick(show);
            await target.waitForTimeout(1_000);
          }
        };
        const savesBefore = seenCount('layouts.save');
        const savesBefore2 = seenCount2('layouts.save');
        // A switch to the already-active panel (or a sidebar toggle)
        // persists nothing, and which panel each context starts on
        // depends on the tour. Cycle both contexts through distinct
        // panels, bounded, until layouts.save has fired in both —
        // the asserts below still require a save in each context.
        const cycle: Array<[string, string]> = [
          ['Explorer', 'Terminal'],
          ['Source Control', 'Explorer'],
          ['Terminal', 'Source Control'],
          ['Explorer', 'Terminal'],
        ];
        for (const [first, secondPanel] of cycle) {
          await Promise.all([switchPanel(page, first), switchPanel(page2, secondPanel)]);
          // layouts.save is debounced 800ms behind the switch and
          // queued per context; poll for both saves (bounded)
          // instead of fixed waits that a slow shard can outrun.
          for (let waited = 0; waited < 8_000; waited += 500) {
            if (
              seenCount('layouts.save') - savesBefore >= 1 &&
              seenCount2('layouts.save') - savesBefore2 >= 1
            )
              break;
            await page.waitForTimeout(500);
          }
          console.log(
            `client-smoke: layout-concurrency cycle ${first}/${secondPanel} ` +
              `first=${seenCount('layouts.save') - savesBefore} ` +
              `second=${seenCount2('layouts.save') - savesBefore2}`,
          );
          if (
            seenCount('layouts.save') - savesBefore >= 1 &&
            seenCount2('layouts.save') - savesBefore2 >= 1
          )
            break;
        }
        console.log(
          `client-smoke: layout-concurrency layouts.save first=${seenCount('layouts.save') - savesBefore} ` +
            `second=${seenCount2('layouts.save') - savesBefore2}`,
        );
        const rejections2 = await page2
          .evaluate(() => {
            const w = window as unknown as { __dockflowSmokeRejections?: string[] };
            return w.__dockflowSmokeRejections ?? [];
          })
          .catch(() => [] as string[]);
        for (const rejection of rejections2) block('rejection', rejection);
        assertExercised(
          'layout-concurrency layouts.save in first context',
          seenCount('layouts.save') - savesBefore >= 1,
        );
        assertExercised(
          'layout-concurrency layouts.save in second context',
          seenCount2('layouts.save') - savesBefore2 >= 1,
        );
        await second.close();
        console.log(`client-smoke: layout-concurrency case done at ${elapsed()}`);
      } catch (error) {
        block('panel', `layout-concurrency case failed: ${String(error).slice(0, 200)}`);
      }
    }
  } else {
    where = 'shell';
    await safeClickButtons('shell (signed out)');
  }
} catch (error) {
  if (!report.blockers.some((b) => b.detail.includes('could not load')))
    block('panel', `smoke aborted: ${String(error).slice(0, 200)}`);
} finally {
  await browser.close();
}

report.blockers = dedupeBlockers(report.blockers);
const verdict = smokeVerdict(report);
const reportPath =
  process.env.DOCKFLOW_SMOKE_REPORT ?? path.join(tmpdir(), 'dockflow-client-smoke.json');
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(verdict.summary);
for (const blocker of report.blockers)
  console.log(`BLOCKER [${blocker.kind}] ${blocker.where}: ${blocker.detail}`);
console.log(`client-smoke report: ${reportPath}`);
process.exit(verdict.ok ? 0 : 1);
