/**
 * Automated client smoke: `bun run test:smoke` (also run by
 * `bun run verify` headless shard, so CI gates on it).
 *
 * Patrik hand-tests only what needs his judgement. This clicks
 * everything else: signs in with the fixed test account, opens every
 * menubar menu, opens every registered panel (scripts/e2e-panels.ts,
 * kept in sync with PANEL_IDS by unit test), and safe-clicks every
 * labelled enabled button in each panel (classification in
 * scripts/client-smoke-plan.ts — destructive/outward/submit controls
 * are skipped with the reason counted). Console errors, page errors
 * and same-origin network failures are blockers, attributed to the
 * panel/menu/button that produced them.
 *
 * Target: DOCKFLOW_URL (default http://127.0.0.1:5173/). Desktop:
 * DOCKFLOW_URL=https://desktop.taildbbf82.ts.net:8443/ bun run test:smoke
 * (extra Chrome args via DOCKFLOW_CHROME_ARGS, report JSON via
 * DOCKFLOW_SMOKE_REPORT). Test account only, never Patrik's.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pwtestDir, resolveChromeBin } from './chrome-bin';
import {
  classifySmokeControl,
  dedupeBlockers,
  isSmokeBlockerError,
  isSmokeBlockerRequestFailure,
  isSmokeBlockerResponse,
  type SmokeBlocker,
  type SmokeReport,
  smokeVerdict,
} from './client-smoke-plan';
import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';
import { E2E_PANELS } from './e2e-panels';

const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
const origin = new URL(url).origin;
const pwtest = pwtestDir();
const chrome = resolveChromeBin();
const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
const maxButtons = Number(process.env.DOCKFLOW_SMOKE_MAX_BUTTONS_PER_PANEL ?? 40);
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
  report.blockers.push({ where, kind, detail: detail.slice(0, 800) });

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
  page.on('pageerror', (error: Error) => {
    if (isSmokeBlockerError(String(error))) block('page', String(error));
  });
  page.on('console', (message: { type: () => string; text: () => string }) => {
    if (message.type() === 'error' && isSmokeBlockerError(message.text()))
      block('console', message.text());
  });
  page.on(
    'response',
    (response: { url: () => string; status: () => number; text: () => Promise<string> }) => {
      if (!isSmokeBlockerResponse(response.url(), response.status(), origin)) return;
      block('network', `${response.status()} ${response.url().slice(origin.length)}`);
      // Attach the body snippet: a bare 400/500 URL does not name
      // the server-side reason (same lesson as e2e-flow).
      const entry = report.blockers[report.blockers.length - 1];
      void response
        .text()
        .then((body) => {
          const snippet = body.replace(/\s+/g, ' ').trim().slice(0, 200);
          if (entry && snippet) entry.detail = `${entry.detail} — ${snippet}`.slice(0, 500);
        })
        .catch(() => undefined);
    },
  );
  page.on(
    'requestfailed',
    (request: { url: () => string; failure: () => { errorText: string } | null }) => {
      const failure = request.failure()?.errorText ?? 'failed';
      if (isSmokeBlockerRequestFailure(request.url(), failure, origin))
        block('network', `${failure} ${request.url().slice(origin.length)}`);
    },
  );
  page.on('dialog', (dialog: { dismiss: () => Promise<void> }) => dialog.dismiss());

  const bodyText = () => page.evaluate(() => document.body?.textContent ?? '').catch(() => '');
  const domClick = (locator: ReturnType<typeof page.locator>) =>
    locator.evaluate((element: HTMLElement) => element.click()).catch(() => undefined);
  const escapeOverlays = async () => {
    await page.keyboard.press('Escape').catch(() => undefined);
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape').catch(() => undefined);
    await page
      .locator('[data-base-ui-inert]')
      .first()
      .waitFor({ state: 'detached', timeout: 3_000 })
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
  console.log(`client-smoke: signedIn=${report.signedIn}`);

  // --- Every menubar menu opens, items enumerated -------------------------
  const menuTriggers = page.locator('[data-slot="menubar-trigger"]');
  const triggerCount = await menuTriggers.count().catch(() => 0);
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
  console.log(`client-smoke: menus=${report.menusOpened.join(',')} items=${report.menuItemsSeen}`);

  // --- Panels + safe-click every labelled button --------------------------
  async function openPanel(title: string, probe: string, panelId: string): Promise<boolean> {
    // Probe inside the panel's own wrapper, visible: body text alone
    // matches sidebar/tab labels for panels that never rendered.
    const probeVisible = () =>
      page
        .evaluate(
          ({ id, text }: { id: string; text: string }) => {
            const root = document.querySelector(`[data-panel-id="${id}"]`);
            if (!root) return false;
            const rect = root.getBoundingClientRect();
            const rendered = rect.width > 0 && rect.height > 0;
            // Rendered wrapper with content is the proof; the probe
            // text may live in a nav section the persisted settings
            // state does not currently show (Preferences opened to a
            // section without the Keybindings label after earlier
            // sweeps). E2e-flow keeps the strict probe assertion.
            const hasContent = (root.textContent ?? '').trim().length > 0;
            return rendered && (hasContent || (document.body?.textContent ?? '').includes(text));
          },
          { id: panelId, text: probe },
        )
        .catch(() => false);
    const openViaPalette = async () => {
      // Command palette, as a user would (mirrors e2e-flow):
      // unpinned panels (Music/Video/Preferences in the default
      // pinned set) have no direct button, and the View > Panels
      // hover submenu does not open reliably headless. Defocus any
      // editable/canvas target first so Ctrl+K reaches the shell.
      await page
        .evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
        .catch(() => undefined);
      await page.keyboard.press('Escape').catch(() => undefined);
      await page.keyboard.press('Control+k').catch(() => undefined);
      const paletteInput = page.locator('[data-slot="command-input"]').first();
      const paletteReady = await paletteInput
        .waitFor({ state: 'visible', timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      if (!paletteReady) return;
      await paletteInput.fill(`Open ${title}`).catch(() => undefined);
      await page.waitForTimeout(1_200);
      const option = page
        .locator('[cmdk-item], [role="option"]', { hasText: `Open ${title}` })
        .first();
      if ((await option.count().catch(() => 0)) > 0) await domClick(option);
      else await page.keyboard.press('Enter').catch(() => undefined);
      await page.waitForTimeout(800);
      await page.keyboard.press('Escape').catch(() => undefined);
    };
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt === 1 || attempt === 3) {
        await openViaPalette();
      } else {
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
          const view = page.getByRole('button', { name: 'View', exact: true }).first();
          if ((await view.count().catch(() => 0)) > 0) {
            await domClick(view);
            await page.waitForTimeout(700);
            const panels = page.getByRole('menuitem', { name: 'Panels', exact: true }).first();
            if ((await panels.count().catch(() => 0)) > 0) {
              await panels.hover({ timeout: 10_000 }).catch(() => undefined);
              await page.waitForTimeout(700);
            }
            const item = page.getByRole('menuitem', { name: title, exact: true }).first();
            if ((await item.count().catch(() => 0)) > 0) await domClick(item);
            await escapeOverlays();
          }
        }
      }
      for (let waited = 0; waited < 6_000; waited += 500) {
        await page.waitForTimeout(500);
        if (await probeVisible()) return true;
      }
    }
    return probeVisible();
  }

  const panelTitles = new Set(E2E_PANELS.map((panel) => panel.title));
  async function safeClickButtons(panelTitle: string, panelId?: string) {
    // Panel sweep clicks panel content only ([data-panel-id] wrapper
    // from the panel registry): enumerating every visible button
    // also clicked shell chrome (repo selector, layout controls)
    // during each panel, misattributing shell behaviour to the panel
    // and destroying shell state for every later panel (CI
    // 2026-12-29: Image sweep clicked the repo selector, then Slide
    // through Appearance never rendered). Menus are enumerated
    // separately above; the signed-out shell sweep passes no panel
    // id and keeps the whole document as its scope.
    const controls = await page
      .evaluate((scopeId: string | undefined) => {
        const root = scopeId ? document.querySelector(`[data-panel-id="${scopeId}"]`) : document;
        if (!root) return [];
        return [...root.querySelectorAll('button')]
          .filter((el) => {
            const button = el as HTMLButtonElement;
            if (button.offsetParent === null) return false;
            if (button.closest('[data-slot="menubar"]')) return false;
            if (button.closest('[role="menu"],[role="dialog"]')) return false;
            return true;
          })
          .map((el) => {
            const button = el as HTMLButtonElement;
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
            };
          });
      }, panelId)
      .catch(() => []);
    const seen = new Set<string>();
    let clickedHere = 0;
    for (const control of controls) {
      if (clickedHere >= maxButtons) break;
      if (panelTitles.has(control.label)) continue;
      if (['Show sidebar', 'Hide sidebar', 'Account', 'Sign in', 'Menu'].includes(control.label))
        continue;
      if (seen.has(control.label)) continue;
      seen.add(control.label);
      const decision = classifySmokeControl(control);
      if (!decision.click) {
        report.buttonsSkipped[decision.reason] = (report.buttonsSkipped[decision.reason] ?? 0) + 1;
        continue;
      }
      where = `panel:${panelTitle} button:${control.label}`;
      const clicked = await page
        .evaluate(
          ({ label, scopeId }: { label: string; scopeId: string | undefined }) => {
            const root = scopeId
              ? document.querySelector(`[data-panel-id="${scopeId}"]`)
              : document;
            if (!root) return false;
            const target = [...root.querySelectorAll('button')].find((el) => {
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
              return (
                text === label &&
                button.offsetParent !== null &&
                !button.disabled &&
                !button.closest('[data-slot="menubar"]')
              );
            }) as HTMLButtonElement | undefined;
            if (!target) return false;
            target.click();
            return true;
          },
          { label: control.label, scopeId: panelId },
        )
        .catch(() => false);
      if (!clicked) continue;
      report.buttonsClicked++;
      clickedHere++;
      await page.waitForTimeout(settleMs);
      // Close whatever the click opened; never confirm a dialog.
      const dialogOpen = await page
        .locator('[role="dialog"]')
        .first()
        .isVisible()
        .catch(() => false);
      const menuOpen = await page
        .locator('[role="menu"]')
        .first()
        .isVisible()
        .catch(() => false);
      if (dialogOpen || menuOpen) await escapeOverlays();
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
    // Optional panel subset for local diagnosis (comma-separated
    // ids/titles); unset in CI, where every panel is exercised.
    const panelFilter = (process.env.DOCKFLOW_SMOKE_PANELS ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
    const panelsToCheck = panelFilter.length
      ? E2E_PANELS.filter(
          (panel) => panelFilter.includes(panel.id) || panelFilter.includes(panel.title),
        )
      : E2E_PANELS;
    if (panelFilter.length)
      console.log(
        `client-smoke: DOCKFLOW_SMOKE_PANELS subset ${panelsToCheck.map((p) => p.id).join(',')}`,
      );
    for (const panel of panelsToCheck) {
      where = `panel:${panel.title}`;
      const opened = await openPanel(panel.title, panel.probe, panel.id);
      if (!opened) {
        report.panelsFailed.push(panel.title);
        const diagnostics = await page
          .evaluate(() => {
            const wrappers = [...document.querySelectorAll('[data-panel-id]')].map((el) => {
              const rect = el.getBoundingClientRect();
              return `${el.getAttribute('data-panel-id')}:${Math.round(rect.width)}x${Math.round(rect.height)}`;
            });
            const dialogs = [...document.querySelectorAll('[role="dialog"],[role="menu"]')]
              .filter((el) => (el as HTMLElement).offsetParent !== null)
              .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60));
            const buttons = [...document.querySelectorAll('button')]
              .map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim())
              .filter(Boolean)
              .slice(0, 30);
            return `wrappers=[${wrappers.join(' ')}] overlays=[${dialogs.join(' | ')}] buttons=[${buttons.join(' | ')}]`;
          })
          .catch(() => 'diagnostics unavailable');
        block(
          'panel',
          `panel ${panel.title} did not render probe "${panel.probe}" — ${diagnostics}`,
        );
        console.log(`client-smoke: panel ${panel.title} FAILED to open — ${diagnostics}`);
        continue;
      }
      report.panelsChecked.push(panel.title);
      const clicked = await safeClickButtons(panel.title, panel.id);
      console.log(`client-smoke: panel ${panel.title} ok, ${clicked} buttons clicked`);
      where = `panel:${panel.title}`;
      await escapeOverlays();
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
