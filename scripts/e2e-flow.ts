/**
 * Headless flow tests: `bun run test:e2e` (also run by `bun run verify`
 * when Chrome + the dev server are available).
 *
 * Real browser (playwright-core + chrome-headless-shell from
 * ~/workspace/tools/pwtest — deliberately no repo dependency) against
 * DOCKFLOW_URL (default http://127.0.0.1:5173): sign in with the fixed
 * test account (created on first run), open panels, change a setting
 * and see it apply + persist across reload, terminal echo round-trip.
 * See docs/plans/test-floor.md.
 */
import { existsSync, globSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
const pwtest = process.env.DOCKFLOW_PWTEST ?? path.join(homedir(), 'workspace/tools/pwtest');
const chrome = globSync(
  'chrome-headless-shell/*/chrome-headless-shell-linux64/chrome-headless-shell',
  {
    cwd: pwtest,
  },
)[0];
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

const EMAIL = 'e2e-test@example.com';
const PASSWORD = 'E2eTest!2026-dockflow';
const markerFile = path.join(tmpdir(), `dockflow-e2e-${process.pid}.txt`);
rmSync(markerFile, { force: true });

const browser = await chromium.launch({
  executablePath: path.join(pwtest, chrome),
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.setDefaultTimeout(60_000);
  const domClick = (locator: ReturnType<typeof page.locator>) =>
    locator.evaluate((element: HTMLElement) => element.click()).catch(() => undefined);
  const bodyText = () => page.evaluate(() => document.body?.textContent ?? '').catch(() => '');
  const pageErrors: string[] = [];
  page.on('pageerror', (error: Error) => pageErrors.push(String(error).slice(0, 200)));

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page
    .getByRole('button', { name: 'Sign in', exact: true })
    .last()
    .waitFor({ timeout: 90_000 })
    .catch(() => undefined);
  check('shell renders', (await bodyText()).includes('Dockflow'));

  // --- Sign in (create the fixed test account on first run) --------------
  const signInButton = page.getByRole('button', { name: 'Sign in', exact: true }).last();
  if (await signInButton.isVisible().catch(() => false)) {
    // Click can be lost while the dev server recompiles (HMR churn);
    // retry until the lazy auth dialog mounts.
    for (let attempt = 0; attempt < 4; attempt++) {
      await signInButton.click().catch(() => undefined);
      const opened = await page
        .locator('#auth-email')
        .waitFor({ timeout: 20_000 })
        .then(() => true)
        .catch(() => false);
      if (opened) break;
      if (attempt === 3) throw new Error('auth dialog did not open');
    }
    await page.locator('#auth-email').fill(EMAIL);
    await page.locator('#auth-password').fill(PASSWORD);
    await domClick(page.locator('form button[type="submit"]').last());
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
      // Account does not exist yet: switch to sign-up and create it.
      // Exact toggle label: /Create account/i also matches the
      // onboarding card behind the dialog.
      await domClick(page.getByRole('button', { name: 'New here? Create account', exact: true }));
      await page.waitForTimeout(800);
      const name = page.locator('#auth-name');
      if (await name.isVisible().catch(() => false)) await name.fill('E2E Test');
      await page.locator('#auth-email').fill(EMAIL);
      await page.locator('#auth-password').fill(PASSWORD);
      await domClick(page.locator('form button[type="submit"]').last());
      await page
        .locator('#auth-email')
        .waitFor({ state: 'hidden', timeout: 30_000 })
        .catch(() => undefined);
    }
  }
  // Session truth, not button visibility (a hidden Sign in button in a
  // collapsed sidebar false-passed this check while signed out).
  const sessionEmail = await page
    .evaluate(async () => {
      const session = await (await fetch('/api/auth/get-session')).json();
      return session?.user?.email as string | undefined;
    })
    .catch(() => undefined);
  check('sign in with test account', sessionEmail === EMAIL, sessionEmail ?? 'no session');

  // Explorer/Terminal need host access (docs/plans/host-access.md),
  // which new accounts start without. On a fresh database (CI) the
  // test account is the first user = machine owner, so it can grant
  // itself through the same admin mutation Settings uses; on a
  // long-lived database the owner grants it once and this is a no-op
  // 403. Either way the panel checks below fail honestly if the
  // grant is missing.
  await page
    .evaluate(async () => {
      const session = await (await fetch('/api/auth/get-session')).json();
      const userId = session?.user?.id as string | undefined;
      if (!userId) return;
      await fetch('/api/trpc/admin.setHostAccess?batch=1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ 0: { userId, hostAccess: true } }),
      });
    })
    .catch(() => undefined);

  // --- Open panels ---------------------------------------------------------
  async function openPanel(name: string, probe: () => Promise<boolean>) {
    // DOM click: real clicks can hang while the dev server recompiles
    // lazy panel chunks; the handler exercised is the same.
    let opened = false;
    for (let attempt = 0; attempt < 4 && !opened; attempt++) {
      await page
        .getByRole('button', { name, exact: true })
        .first()
        .evaluate((element: HTMLElement) => element.click())
        .catch(() => undefined);
      await page.waitForTimeout(4000);
      opened = await probe();
    }
    check(`open ${name} panel`, opened);
  }

  await openPanel('Explorer', async () => (await bodyText()).includes('package.json'));
  await openPanel('Settings', async () =>
    page
      .locator('[data-setting-key], input[placeholder*="Search" i]')
      .first()
      .isVisible()
      .catch(() => false),
  );

  // --- Settings change: density applies live and persists ------------------
  const densityBefore = await page.evaluate(() => document.documentElement.dataset.density);
  const targetDensity = densityBefore === 'compact' ? 'spacious' : 'compact';
  const targetLabel = targetDensity === 'compact' ? 'Compact' : 'Spacious';
  // Jump to the Appearance section if the density field is not mounted.
  const densityField = page.locator('[data-setting-key="appearance.density"]');
  if (!(await densityField.isVisible().catch(() => false))) {
    await page
      .getByText('Appearance', { exact: true })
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
  await page.waitForTimeout(1500);
  await page.keyboard.type(`echo dockflow-e2e-ok > ${markerFile}\n`);
  let echoed = '';
  for (let attempt = 0; attempt < 20 && !echoed; attempt++) {
    await page.waitForTimeout(500);
    if (existsSync(markerFile)) echoed = readFileSync(markerFile, 'utf8').trim();
  }
  check('terminal echo executes in PTY', echoed === 'dockflow-e2e-ok', echoed || 'no marker file');

  check('no page errors during flow', pageErrors.length === 0, pageErrors[0] ?? '');
  if (failures > 0) {
    const shot = path.join(tmpdir(), 'dockflow-e2e-failure.png');
    await page.screenshot({ path: shot }).catch(() => undefined);
    console.log(`failure screenshot: ${shot}`);
  }
} finally {
  await browser.close();
  rmSync(markerFile, { force: true });
}

console.log(`e2e-flow: ${failures === 0 ? 'all ok' : `${failures} failures`}`);
process.exit(failures ? 1 : 0);
