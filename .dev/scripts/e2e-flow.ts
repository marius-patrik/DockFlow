/**
 * Headless flow tests: `bun run test:e2e` (also run by `bun run verify`
 * when Chrome + the dev server are available).
 *
 * Real browser (playwright-core + chrome-headless-shell from
 * ~/workspace/tools/pwtest — deliberately no repo dependency) against
 * DOCKFLOW_URL (default http://127.0.0.1:5173): sign in with the fixed
 * test account (created on first run), open panels, change a setting
 * and see it apply + persist across reload, terminal echo round-trip.
 * See .agents/requirements/test-floor.md.
 */
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { firstSuccessVerdict } from '../../packages/client/src/lib/measurement/first-success-verdict';
import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';
import { defaultLayoutVerdict } from './e2e-default-layout';
import { E2E_PANELS, type PanelRenderFacts, panelRenderVerdict } from './e2e-panels';
import { isSmokeBlockerConsole } from './is-smoke-blocker-console';
import { isTrpcUrl } from './is-trpc-url';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';
import { seedCoachMarksSeen } from './seed-coach-marks-seen';
import { SMOKE_REJECTION_INIT_SCRIPT } from './smoke-rejection-init-script';
import { trpcErrorFromPayload } from './trpc-error-from-payload';

const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
const pwtest = pwtestDir();
const chrome = resolveChromeBin();
const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');

if (!chrome || !existsSync(playwrightEntry)) {
  console.error(`e2e-flow: playwright-core/chrome not found under ${pwtest}`);
  process.exit(2);
}

// playwright-core is an external test tool, not a repo dependency; the
// page/browser handles are used structurally.
// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const EMAIL = E2E_EMAIL;
const PASSWORD = E2E_PASSWORD;

const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  // Fresh profile: seed the first-use tour as seen so its overlay
  // never obscures panel probes/screenshots (DOCKFLOW_KEEP_TOUR=1
  // keeps it for tour work).
  if (process.env.DOCKFLOW_KEEP_TOUR !== '1') await seedCoachMarksSeen(page);
  page.setDefaultTimeout(60_000);
  await page.addInitScript(SMOKE_REJECTION_INIT_SCRIPT);
  const domClick = (locator: ReturnType<typeof page.locator>) =>
    locator.evaluate((element: HTMLElement) => element.click()).catch(() => undefined);
  const bodyText = () => page.evaluate(() => document.body?.textContent ?? '').catch(() => '');
  // Fresh profiles get the remote-server startup dialog (no servers
  // configured); it modal-blocks panel probes until dismissed.
  const dismissServerDialog = async () => {
    const button = page.locator('button', { hasText: 'Continue without a server' }).first();
    if ((await button.count().catch(() => 0)) > 0) {
      await domClick(button);
      await page.waitForTimeout(500);
    }
  };
  const pageErrors: string[] = [];
  page.on('pageerror', (error: Error) => pageErrors.push(String(error).slice(0, 200)));
  const consoleErrors: string[] = [];
  page.on('console', (message: { type: () => string; text: () => string }) => {
    if (!isSmokeBlockerConsole(message.type(), message.text())) return;
    // The sign-in probe against a not-yet-created test account logs a
    // browser-level 401 resource error; that is the expected auth
    // answer the flow then handles by creating the account, not an
    // app console blocker.
    if (/Failed to load resource.*\b401\b/.test(message.text())) return;
    consoleErrors.push(message.text().slice(0, 200));
  });
  const authResponses: string[] = [];
  // Failed responses named with method, URL and a body snippet: the
  // browser console error for a 500 ("Failed to load resource: the
  // server responded with a status of 500") carries no URL, so a
  // console-clean FAIL alone cannot identify the endpoint that broke
  // (CI headless, 2026-12-29: panel Preferences console clean, 500,
  // endpoint unnamed in both the flow log and the server log).
  const badResponses: string[] = [];
  page.on(
    'response',
    (response: {
      url: () => string;
      status: () => number;
      request: () => { method: () => string };
      text: () => Promise<string>;
    }) => {
      if (response.url().includes('/api/auth/'))
        authResponses.push(`${response.status()} ${response.url().split('/api/auth/')[1]}`);
      if (response.status() < 400) {
        if (isTrpcUrl(response.url()))
          void response
            .text()
            .then((body) => {
              const error = trpcErrorFromPayload(body);
              if (error) badResponses.push(`tRPC error payload ${response.url()} — ${error}`);
            })
            .catch(() => undefined);
        return;
      }
      // The sign-in probe against a not-yet-created test account gets
      // the expected 401 the flow then handles by creating the
      // account (same exclusion as the console handler above).
      if (response.status() === 401 && response.url().includes('/api/auth/')) return;
      const label = `${response.status()} ${response.request().method()} ${response.url()}`;
      badResponses.push(label);
      const index = badResponses.length - 1;
      void response
        .text()
        .then((body) => {
          const snippet = body.replace(/\s+/g, ' ').trim().slice(0, 300);
          if (snippet) badResponses[index] = `${label} — ${snippet}`;
        })
        .catch(() => undefined);
    },
  );
  // Terminal PTY output frames: the WebGL renderer keeps no DOM rows
  // to probe, and the PTY may run on another host (desktop client),
  // so the echo round-trip asserts on the wire output itself.
  const terminalOutput: string[] = [];
  page.on(
    'websocket',
    (socket: {
      url: () => string;
      on: (event: string, handler: (frame: { payload: unknown }) => void) => void;
    }) => {
      if (!socket.url().includes('/api/terminal')) return;
      socket.on('framereceived', (frame) => terminalOutput.push(String(frame.payload)));
    },
  );

  const firstSuccessStart = Date.now();
  const laps: string[] = [];
  const lap = (label: string) =>
    laps.push(`${label} ${((Date.now() - firstSuccessStart) / 1000).toFixed(1)}s`);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  // Exact text only: the statusbar's "sign in for git" also contains
  // "Sign in" (case-insensitive substring) and opens no auth dialog —
  // matching it made sign-in fail against the desktop client, whose
  // default layout collapses the sidebar that carries the real
  // account Sign in button.
  const exactSignIn = () => page.locator('button', { hasText: /^Sign in$/ });
  // Wait for the shell, not Sign in itself: with the sidebar collapsed
  // the account button is not mounted at all, so waiting on it burned
  // the full 90s before the expand step below could run.
  await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll('button')].some(
          (button) =>
            button.textContent?.trim() === 'Sign in' ||
            ['Show sidebar', 'Hide sidebar'].includes(button.getAttribute('aria-label') ?? ''),
        ),
      undefined,
      { timeout: 90_000 },
    )
    .catch(() => undefined);
  lap('shell');
  check('shell renders', (await bodyText()).includes('Dockflow'));
  await dismissServerDialog();
  // Expand the sidebar when the default layout collapsed it, as a user
  // would to reach Sign in; restored after sign-in so the default
  // layout snapshot below still measures the untouched default.
  let sidebarWasCollapsed = false;
  const visibleExactSignIn = async () => {
    const buttons = exactSignIn();
    for (let i = 0; i < (await buttons.count().catch(() => 0)); i++) {
      if (
        await buttons
          .nth(i)
          .isVisible()
          .catch(() => false)
      )
        return true;
    }
    return false;
  };
  // Retry the expand: the toggle click can land before the shell
  // finishes mounting (desktop verify flake, sign-in count 0).
  for (let attempt = 0; attempt < 6 && !(await visibleExactSignIn()); attempt++) {
    const showSidebarButton = page
      .getByRole('button', { name: 'Show sidebar', exact: true })
      .first();
    if ((await showSidebarButton.count().catch(() => 0)) > 0) {
      await domClick(showSidebarButton);
      sidebarWasCollapsed = true;
    }
    await page.waitForTimeout(1500);
  }

  // --- Sign in (create the fixed test account on first run) --------------
  // Several account-control variants mount at once (sidebar/bar/activity)
  // and the layout hides all but one: .last() can be the hidden variant,
  // which previously made this whole block skip and the signed-in check
  // false-pass. Pick the visible Sign in button; DOM-click it (same
  // handler, immune to overlay/HMR click loss).
  // DOM locator, not getByRole: every account-control variant sits in a
  // layout region this profile hides, so role queries (which exclude
  // accessibility-hidden elements) match nothing even though the
  // buttons exist. DOM click exercises the same handler.
  const signInButtons = exactSignIn();
  let signInButton = signInButtons.first();
  for (let i = 0; i < (await signInButtons.count().catch(() => 0)); i++) {
    if (
      await signInButtons
        .nth(i)
        .isVisible()
        .catch(() => false)
    ) {
      signInButton = signInButtons.nth(i);
      break;
    }
  }
  // Diagnostics ride on FAIL lines only when sign-in actually fails:
  // verify surfaces every ^FAIL line, so unconditional diagnostics made
  // a green run look red. Buffer them; flush below on failure.
  const authDiagnostics: string[] = [
    `sign-in-buttons: count=${await signInButtons.count().catch(() => -1)} body=${(await bodyText()).replace(/\s+/g, ' ').slice(0, 300)}`,
  ];
  if ((await signInButtons.count().catch(() => 0)) > 0) {
    // Click can be lost while the dev server recompiles (HMR churn);
    // retry until the lazy auth dialog mounts.
    for (let attempt = 0; attempt < 4; attempt++) {
      await domClick(signInButton);
      const opened = await page
        .locator('#auth-email')
        .waitFor({ timeout: 20_000 })
        .then(() => true)
        .catch(() => false);
      if (opened) break;
      if (attempt === 3) throw new Error('auth dialog did not open');
    }
    lap('auth-dialog');
    await page.locator('#auth-email').fill(EMAIL);
    await page.locator('#auth-password').fill(PASSWORD);
    const filled = await page
      .evaluate(() => {
        const email = document.querySelector<HTMLInputElement>('#auth-email');
        const password = document.querySelector<HTMLInputElement>('#auth-password');
        const submit = document.querySelector<HTMLButtonElement>(
          'form:has(#auth-email) button[type="submit"]',
        );
        return `email=${email?.value ?? 'missing'} passwordLength=${password?.value.length ?? -1} submit=${submit ? `${submit.textContent?.trim()}/disabled=${submit.disabled}` : 'missing'}`;
      })
      .catch(() => 'evaluate failed');
    authDiagnostics.push(`auth-filled: ${filled}`);
    await page.locator('#auth-password').press('Enter');
    lap('auth-submitted');
    // Poll for the outcome: dialog closes on success (slow on a dev
    // server compiling the signed-in shell), or shows the incorrect-
    // credentials error when the account does not exist yet. A fixed
    // 20s hidden-wait fell through to the create-account path on a
    // slow-but-successful sign-in and burned another 30s there.
    for (let waited = 0; waited < 90_000; waited += 1000) {
      const emailVisible = await page
        .locator('#auth-email')
        .isVisible()
        .catch(() => false);
      if (!emailVisible) break;
      const text = await page
        .locator('[role="dialog"]')
        .first()
        .innerText({ timeout: 1000 })
        .catch(() => '');
      if (/incorrect|failed/i.test(text)) break;
      await page.waitForTimeout(1000);
    }
    const dialogText = await page
      .locator('[role="dialog"]')
      .first()
      .innerText({ timeout: 1000 })
      .catch(() => '');
    authDiagnostics.push(
      `auth-after-submit: responses=[${authResponses.join(' | ')}] dialog=[${dialogText.replace(/\s+/g, ' ').slice(0, 300)}]`,
    );
    if (
      await page
        .locator('#auth-email')
        .isVisible()
        .catch(() => false)
    ) {
      // Account does not exist yet: switch to sign-up and create it.
      await domClick(page.locator('[role="dialog"] button', { hasText: 'Create account' }).last());
      await page.waitForTimeout(800);
      const name = page.locator('#auth-name');
      if (await name.isVisible().catch(() => false)) await name.fill('E2E Test');
      await page.locator('#auth-email').fill(EMAIL);
      await page.locator('#auth-password').fill(PASSWORD);
      await domClick(page.locator('form:has(#auth-email) button[type="submit"]').first());
      await page
        .locator('#auth-email')
        .waitFor({ state: 'hidden', timeout: 30_000 })
        .catch(() => undefined);
    }
  }
  // Poll for the signed-in shell: the dialog closes before the
  // session propagates to the sidebar/account surfaces. Button/body
  // visibility alone can false-pass while signed out (a hidden Sign in
  // button in a collapsed sidebar), so the session endpoint is the
  // truth: signed in means the server session is the test account.
  let signedIn = false;
  let signedInBody = '';
  let sessionEmail: string | undefined;
  for (let waited = 0; waited < 60_000 && !signedIn; waited += 1000) {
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
    signedInBody = (await bodyText()).replace(/\s+/g, ' ');
    sessionEmail = await page
      .evaluate(async () => {
        const session = await (await fetch('/api/auth/get-session')).json();
        return session?.user?.email as string | undefined;
      })
      .catch(() => undefined);
    signedIn =
      !visibleSignIn && !signedInBody.includes('Sign in to browse files') && sessionEmail === EMAIL;
    if (!signedIn) await page.waitForTimeout(1000);
  }
  if (!signedIn) for (const line of authDiagnostics) console.log(`FAIL diagnostic ${line}`);
  lap('signed-in');
  check(
    'sign in with test account',
    signedIn,
    signedIn
      ? ''
      : `session=${sessionEmail ?? 'none'} auth=[${authResponses.join(' | ')}] body=${signedInBody.slice(0, 300)}`,
  );

  await dismissServerDialog();
  if (sidebarWasCollapsed) {
    // DOM label search, not getByRole: the toggle can sit in a region
    // role queries treat as hidden (same trap as Sign in above).
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('button')].find(
        (candidate) => candidate.getAttribute('aria-label') === 'Hide sidebar',
      );
      button?.click();
    });
    await page.waitForTimeout(1200);
  }

  // --- Open panels ---------------------------------------------------------
  async function openPanel(name: string, probe: () => Promise<boolean>) {
    // DOM click: real clicks can hang while the dev server recompiles
    // lazy panel chunks; the handler exercised is the same.
    let opened = false;
    for (let attempt = 0; attempt < 4 && !opened; attempt++) {
      // Click the panel's own button, never a same-named button inside
      // an open panel: the one Settings app's nav carries Terminal/
      // Browser/Database/... sections, and clicking one switches the
      // form section instead of opening that panel. The panel's own
      // button lives in the shell chrome, outside every panel host.
      const clickedPanelButton = await page
        .evaluate((panelName: string) => {
          const candidates = [...document.querySelectorAll<HTMLButtonElement>('button')].filter(
            (element) =>
              !element.closest('[data-panel-id]') &&
              (element.getAttribute('aria-label') === panelName ||
                element.textContent?.trim().replace(/\s+/g, ' ') === panelName),
          );
          const target =
            candidates.find((element) => element.getClientRects().length > 0) ?? candidates[0];
          target?.click();
          return Boolean(target);
        }, name)
        .catch(() => false);
      if (clickedPanelButton) {
        // Panel button clicked; the probe below decides.
      } else if (
        (await page
          .getByRole('button', { name: 'Show sidebar', exact: true })
          .first()
          .count()
          .catch(() => 0)) > 0
      ) {
        // Sidebar collapsed completely (default layout; also after the
        // density reload): pinned panel buttons do not exist until it
        // is expanded, as a user would. Next attempt clicks the panel.
        await page
          .getByRole('button', { name: 'Show sidebar', exact: true })
          .first()
          .evaluate((element: HTMLElement) => element.click())
          .catch(() => undefined);
        await page.waitForTimeout(1200);
      } else {
        // No direct button (unpinned panel, or Preferences with the
        // sidebar collapsed): open it through the command
        // palette, as a user would — Ctrl+K, "Open <panel>", Enter.
        // The View > Panels submenu does not open reliably headless
        // (hover submenu), and the palette is the omnibar surface
        // TODO row 8 verifies anyway. First palette open lazy-compiles
        // its chunk on a dev server, so the input wait is generous.
        await page.keyboard.press('Control+k').catch(() => undefined);
        const paletteInput = page.locator('[data-slot="command-input"]').first();
        const paletteReady = await paletteInput
          .waitFor({ state: 'visible', timeout: 30_000 })
          .then(() => true)
          .catch(() => false);
        if (paletteReady) {
          await paletteInput.fill(`Open ${name}`).catch(() => undefined);
          await page.waitForTimeout(1200);
          const option = page
            .locator('[cmdk-item], [role="option"]', { hasText: `Open ${name}` })
            .first();
          if ((await option.count().catch(() => 0)) > 0)
            await option.click({ timeout: 10_000 }).catch(() => undefined);
          else await page.keyboard.press('Enter').catch(() => undefined);
          await page.waitForTimeout(800);
          await page.keyboard.press('Escape').catch(() => undefined);
        }
      }
      for (let waited = 0; waited < 10000 && !opened; waited += 500) {
        await page.waitForTimeout(500);
        opened = await probe();
      }
    }
    check(`open ${name} panel`, opened);
    if (!opened) {
      // Diagnostics: verify only surfaces FAIL lines, so state that
      // explains the failure must ride on one.
      const buttons = await page
        .evaluate(() =>
          [...document.querySelectorAll('button')]
            .map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim() ?? '')
            .filter(Boolean)
            .slice(0, 40)
            .join(' | '),
        )
        .catch(() => '');
      const body = (await bodyText()).replace(/\s+/g, ' ').slice(0, 600);
      console.log(`FAIL diagnostic ${name}: buttons=[${buttons}]`);
      console.log(`FAIL diagnostic ${name}: body=[${body}]`);
      console.log(`FAIL diagnostic ${name}: pageErrors=[${pageErrors.join(' | ')}]`);
    }
    return opened;
  }

  // --- Default layout (TODO row 5) -----------------------------------------
  // Snapshot the shell as first sign-in presents it, toggle the sidebar,
  // click a decorative chevron, and assert every aspect by name. The
  // chevrons are decoration (action none): clicking one must leave the
  // sidebar state exactly as the toggle left it.
  const shellSnapshot = () =>
    page.evaluate(() => {
      const visible = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return false;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.display !== 'none' &&
          style.visibility !== 'hidden'
        );
      };
      const toggle = [...document.querySelectorAll('button')].find((button) =>
        ['Show sidebar', 'Hide sidebar'].includes(button.getAttribute('aria-label') ?? ''),
      );
      return {
        titlebarVisible: visible('[data-shell-region-chrome="titlebar"]'),
        statusbarVisible: visible('[data-shell-region-chrome="statusbar"]'),
        omnibarVisible: visible('[data-shell-element="omnibar"]'),
        sidebarLabel: toggle?.getAttribute('aria-label') ?? '',
        // Decorative chevron: a placeable Chevron element, or the
        // omnibar location switcher's chevrons-up-down (the default
        // Dockflow layout since 2026-12-29 puts the chevron there).
        chevronPresent:
          [...document.querySelectorAll('button')].some((button) =>
            (button.getAttribute('aria-label') ?? '').startsWith('Chevron '),
          ) ||
          Boolean(
            document.querySelector(
              '[data-shell-element="omnibar"] [data-decorative-chevron], [data-shell-element="omnibar"] svg path[d="m7 15 5 5 5-5"]',
            ),
          ),
      };
    });
  const clickShellButton = async (labels: string[]) => {
    await page.evaluate((wanted: string[]) => {
      const button = [...document.querySelectorAll('button')].find((candidate) =>
        wanted.some((label) =>
          label.endsWith('*')
            ? (candidate.getAttribute('aria-label') ?? '').startsWith(label.slice(0, -1))
            : candidate.getAttribute('aria-label') === label,
        ),
      );
      button?.click();
    }, labels);
    await page.waitForTimeout(1200);
  };
  const layoutBefore = await shellSnapshot();
  await clickShellButton(['Show sidebar', 'Hide sidebar']);
  const layoutAfterToggle = await shellSnapshot();
  await clickShellButton(['Chevron *']);
  // Default layout's chevron lives in the omnibar location switcher:
  // clicking it opens the location popover and must not touch the
  // sidebar. Escape closes the popover before the snapshot.
  await page.evaluate(() => {
    const chevron = document.querySelector(
      '[data-shell-element="omnibar"] [data-decorative-chevron], [data-shell-element="omnibar"] svg path[d="m7 15 5 5 5-5"]',
    );
    chevron?.closest('button')?.click();
  });
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.waitForTimeout(400);
  const layoutAfterChevron = await shellSnapshot();
  const layoutVerdict = defaultLayoutVerdict({
    titlebarVisible: layoutBefore.titlebarVisible,
    statusbarVisible: layoutBefore.statusbarVisible,
    omnibarVisible: layoutBefore.omnibarVisible,
    sidebarLabelBefore: layoutBefore.sidebarLabel,
    sidebarLabelAfterToggle: layoutAfterToggle.sidebarLabel,
    chevronPresent: layoutBefore.chevronPresent,
    sidebarLabelAfterChevron: layoutAfterChevron.sidebarLabel,
  });
  check(
    'default layout correct signed in',
    layoutVerdict.ok,
    layoutVerdict.ok
      ? layoutVerdict.passed.join(', ')
      : `failed: ${layoutVerdict.failed.join(', ')} snapshot=${JSON.stringify({ layoutBefore, layoutAfterToggle, layoutAfterChevron })}`,
  );

  // Expand the sidebar so the pinned panel buttons exist, as a user would.
  const showSidebar = page.getByRole('button', { name: 'Show sidebar', exact: true }).first();
  if ((await showSidebar.count().catch(() => 0)) > 0) {
    await showSidebar.evaluate((element: HTMLElement) => element.click()).catch(() => undefined);
    await page.waitForTimeout(1200);
  }
  lap('layout');
  const explorerOpened = await openPanel('Explorer', async () =>
    (await bodyText()).includes('package.json'),
  );
  // Production-grade bar (TODO row 35): timed headless first success —
  // navigation start to a signed-in panel showing real file content,
  // inside the 60s budget. The guided human run remains the other
  // half of the accept condition, so the checklist box stays open.
  const firstSuccess = firstSuccessVerdict({
    elapsedMs: Date.now() - firstSuccessStart,
    succeeded: explorerOpened === true,
  });
  lap('explorer');
  check(
    'first success within 60s (headless)',
    firstSuccess.met,
    `${firstSuccess.detail} laps: ${laps.join(', ')} auth: ${authResponses.join(' | ')}`,
  );
  await openPanel('Preferences', async () =>
    page
      .locator('[data-setting-key], input[placeholder*="Search" i]')
      .first()
      .isVisible()
      .catch(() => false),
  );
  // Density lives in the Appearance section of the one Settings app;
  // the nav jump below mounts it (no separate Appearance panel).

  // --- Settings change: density applies live and persists ------------------
  const densityBefore = await page.evaluate(() => document.documentElement.dataset.density);
  const targetDensity = densityBefore === 'compact' ? 'spacious' : 'compact';
  const targetLabel = targetDensity === 'compact' ? 'Compact' : 'Spacious';
  // Jump to the Appearance section if the density field is not mounted.
  const densityField = page.locator('[data-setting-key="appearance.density"]');
  if (!(await densityField.isVisible().catch(() => false))) {
    // Scope to the section nav so the click switches the form section.
    await page
      .locator('nav[aria-label="Settings sections"] button', { hasText: 'Appearance' })
      .filter({ visible: true })
      .first()
      .click()
      .catch(() => undefined);
    await page.waitForTimeout(1200);
  }
  await densityField.scrollIntoViewIfNeeded().catch(() => undefined);
  await page.locator('#setting-appearance\\.density').click();
  await page.waitForTimeout(600);
  await page.getByRole('option', { name: targetLabel, exact: true }).click();
  await page.waitForTimeout(1200);
  const densityAfter = await page.evaluate(() => document.documentElement.dataset.density);
  check(
    'settings change applies live (density)',
    densityAfter === targetDensity,
    `${densityBefore} -> ${densityAfter}`,
  );

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 180_000 });
  let densityReloaded: string | undefined;
  for (let attempt = 0; attempt < 30; attempt++) {
    await page.waitForTimeout(1000);
    densityReloaded = await page
      .evaluate(() => document.documentElement.dataset.density)
      .catch(() => undefined);
    if (densityReloaded === targetDensity) break;
  }
  check('settings change persists across reload', densityReloaded === targetDensity);

  // --- Terminal echo round-trip ---------------------------------------------
  await openPanel('Terminal', async () =>
    page
      .locator('.xterm')
      .first()
      .isVisible()
      .catch(() => false),
  );
  await page
    .locator('.xterm-helper-textarea')
    .first()
    .focus()
    .catch(() => undefined);
  await page.waitForTimeout(3000);
  // Wire-output probe, not a marker file or DOM rows: the PTY may run
  // on another host (desktop client) and the WebGL renderer keeps no
  // DOM rows. The typed command echoes back as `echo dockflow-e2e-ok`;
  // only real PTY output is the text alone on its own line.
  await page.keyboard.type('echo dockflow-e2e-ok\n');
  let echoed = '';
  for (let attempt = 0; attempt < 30 && !echoed; attempt++) {
    await page.waitForTimeout(500);
    // Strip ANSI/OSC sequences (PowerShell colours its prompt and
    // resets attributes before the output line).
    const plainOutput = terminalOutput
      .join('')
      // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping terminal escapes
      .replace(/\u001b\][^\u0007]*\u0007/g, '')
      // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping terminal escapes
      .replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '');
    if (/(^|[\r\n])dockflow-e2e-ok[\r\n]/.test(plainOutput)) echoed = 'dockflow-e2e-ok';
  }
  check(
    'terminal echo executes in PTY',
    echoed === 'dockflow-e2e-ok',
    echoed || `no output line in ${terminalOutput.length} terminal frames`,
  );

  // --- Every implemented panel renders signed in ---------------------------
  // Desktop rows 3-4: panel by panel, screenshot evidence when
  // DOCKFLOW_E2E_SCREENSHOT_DIR is set, console blockers named per panel.
  const screenshotDir = process.env.DOCKFLOW_E2E_SCREENSHOT_DIR;
  // Panel-render assertion: collect the panel host's own facts and
  // let panelRenderVerdict decide — body text carries every panel
  // title in the sidebar/tab strip, so it never proves a render.
  let lastPanelFacts: PanelRenderFacts | null = null;
  const panelRendered = async (panel: (typeof E2E_PANELS)[number]): Promise<boolean> => {
    const facts = (await page
      .evaluate(
        ({ id, probe }: { id: string; probe: string }): PanelRenderFacts => {
          const host = document.querySelector<HTMLElement>(`[data-panel-id="${id}"]`);
          const rect = host?.getBoundingClientRect();
          const hostVisible =
            host !== null &&
            rect !== undefined &&
            rect.width > 0 &&
            rect.height > 0 &&
            getComputedStyle(host).visibility !== 'hidden' &&
            getComputedStyle(host).display !== 'none';
          const tab = document.querySelector(`[data-ctx-type="tab"][data-ctx-panel-id="${id}"]`);
          const text = host?.textContent ?? '';
          const contentElements = host
            ? [...host.querySelectorAll('*')].filter((el) => {
                const box = el.getBoundingClientRect();
                if (box.width === 0 || box.height === 0) return false;
                return (
                  (el.textContent?.trim().length ?? 0) > 0 ||
                  el.matches('canvas, svg, input, button, select, textarea, [role]')
                );
              }).length
            : 0;
          return {
            hostVisible,
            tabSelected: tab?.getAttribute('aria-selected') === 'true',
            loading: host?.querySelector('[role="status"][aria-label^="Loading"]') != null,
            probeInHost: text.includes(probe),
            errorFallback:
              text.includes(`Unknown panel: ${id}`) || text.includes('Sign in to use this panel'),
            contentElements,
          };
        },
        { id: panel.id, probe: panel.probe },
      )
      .catch(() => null)) as PanelRenderFacts | null;
    // Record, do not print: this probe polls every 500ms while a panel
    // chunk loads, so a FAIL line per poll floods verify's failure
    // window (Music: 39+ identical loading facts in book PR #1920,
    // hiding the real failures) even when the panel then opens. The
    // facts print once below, only if the panel never opens.
    lastPanelFacts = facts;
    return facts !== null && panelRenderVerdict(facts);
  };
  for (const panel of E2E_PANELS) {
    const pageBefore = pageErrors.length;
    const consoleBefore = consoleErrors.length;
    const badBefore = badResponses.length;
    const panelOpened = await openPanel(panel.title, () => panelRendered(panel));
    if (!panelOpened)
      console.log(`FAIL diagnostic ${panel.title} facts=${JSON.stringify(lastPanelFacts)}`);
    if (screenshotDir) {
      await page
        .screenshot({ path: path.join(screenshotDir, `panel-${panel.id}.png`) })
        .catch(() => undefined);
    }
    const newErrors = [
      ...pageErrors.slice(pageBefore),
      ...consoleErrors.slice(consoleBefore),
      ...badResponses.slice(badBefore),
    ];
    check(`panel ${panel.title} console clean`, newErrors.length === 0, newErrors[0] ?? '');
    // Titlebar fit at 1600: every visible global-toolbar child sits
    // inside the toolbar box (overflow goes to "More", never clips),
    // and no tour overlay obscures the panel. Regression: the
    // toolbar mounted after a null first render never got its
    // ResizeObserver, so Document's actions clipped instead of
    // overflowing.
    // Overflow into "More" is ResizeObserver-driven: wait for the
    // toolbar to settle before measuring fit (assertion unchanged).
    await page
      .waitForFunction(
        () => {
          const toolbar = document.querySelector('[data-global-toolbar]');
          if (!toolbar) return true;
          const box = toolbar.getBoundingClientRect();
          return [...toolbar.children].every((child) => {
            if (child.hasAttribute('inert')) return true;
            const rect = child.getBoundingClientRect();
            return rect.width === 0 || (rect.left >= box.left - 1 && rect.right <= box.right + 1);
          });
        },
        null,
        { timeout: 5_000 },
      )
      .catch(() => undefined);
    const chromeFit = await page
      .evaluate(() => {
        const toolbar = document.querySelector('[data-global-toolbar]');
        const coach = document.querySelector('[data-coach-mark]');
        if (!toolbar) return { toolbar: false, clipped: 0, coach: Boolean(coach), detail: '' };
        const box = toolbar.getBoundingClientRect();
        const clippedChildren = [...toolbar.children].filter((child) => {
          if (child.hasAttribute('inert')) return false;
          const rect = child.getBoundingClientRect();
          return rect.width > 0 && (rect.left < box.left - 1 || rect.right > box.right + 1);
        });
        const detail = clippedChildren
          .map((child) => {
            const rect = child.getBoundingClientRect();
            const label =
              child.getAttribute('aria-label') ?? child.textContent?.trim().slice(0, 40) ?? '';
            return `${label} [${Math.round(rect.left)},${Math.round(rect.right)}] box [${Math.round(box.left)},${Math.round(box.right)}]`;
          })
          .join('; ');
        return { toolbar: true, clipped: clippedChildren.length, coach: Boolean(coach), detail };
      })
      .catch(() => ({ toolbar: false, clipped: -1, coach: false, detail: '' }));
    check(
      `panel ${panel.title} titlebar toolbar fits`,
      chromeFit.clipped === 0,
      chromeFit.toolbar ? `${chromeFit.clipped} clipped ${chromeFit.detail}` : 'no toolbar actions',
    );
    check(`panel ${panel.title} no tour overlay`, !chromeFit.coach);
  }

  // --- Sheet close/reopen: unmount + render-read warnings ------------------
  // Opening alone never unmounts Univer's React root or re-renders the
  // sidebar sections against a failing snapshot; closing and reopening
  // the tab exercises both (2026-12-28 21:59: synchronous
  // unmount + ToastList update while rendering). Console errors are
  // React warnings here, so the clean check below is the gate.
  {
    const pageBefore = pageErrors.length;
    const consoleBefore = consoleErrors.length;
    const badBefore = badResponses.length;
    await openPanel('Sheet', async () => (await bodyText()).includes('Sheet'));
    const closeSheet = page.getByRole('button', { name: 'Close Sheet', exact: true }).first();
    if ((await closeSheet.count().catch(() => 0)) > 0) {
      await closeSheet.evaluate((element: HTMLElement) => element.click()).catch(() => undefined);
      await page.waitForTimeout(1500);
    }
    await openPanel('Sheet', async () => (await bodyText()).includes('Sheet'));
    await page.waitForTimeout(1500);
    const newErrors = [
      ...pageErrors.slice(pageBefore),
      ...consoleErrors.slice(consoleBefore),
      ...badResponses.slice(badBefore),
    ];
    check('sheet close/reopen console clean', newErrors.length === 0, newErrors[0] ?? '');
  }

  const rejections = await page
    .evaluate(() => {
      const w = window as unknown as { __dockflowSmokeRejections?: string[] };
      return w.__dockflowSmokeRejections ?? [];
    })
    .catch(() => [] as string[]);
  check('no unhandled rejections during flow', rejections.length === 0, rejections[0] ?? '');
  check('no page errors during flow', pageErrors.length === 0, pageErrors[0] ?? '');
  check(
    'no console errors during flow',
    consoleErrors.length === 0,
    consoleErrors[0]
      ? `${consoleErrors[0]} | ${badResponses[0] ?? 'no failed response captured'}`
      : '',
  );
  check('no failed responses during flow', badResponses.length === 0, badResponses[0] ?? '');
  if (failures > 0) {
    const shot = path.join(tmpdir(), 'dockflow-e2e-failure.png');
    await page.screenshot({ path: shot }).catch(() => undefined);
    console.log(`failure screenshot: ${shot}`);
  }
} finally {
  await browser.close();
}

console.log(`e2e-flow: ${failures === 0 ? 'all ok' : `${failures} failures`}`);
process.exit(failures ? 1 : 0);
