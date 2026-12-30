import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { densitySeedSettings } from './density-seed-settings';
import { GEOMETRY_DENSITIES } from './geometry-probe-headless';
import { collectStableInput } from './geometry-probe-headless-collect-stable-input';
import { reportResult } from './geometry-probe-headless-report-result';
import { signInWithTestAccount } from './geometry-probe-headless-sign-in-with-test-account';
import { waitForSeededProfileApplied } from './geometry-probe-headless-wait-for-seeded-profile-applied';
import { parseGeometryArgs } from './parse-geometry-args';
import { profileSeedSettings } from './profile-seed-settings';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';

export async function main(): Promise<void> {
  const args = parseGeometryArgs(process.argv.slice(2));
  const pwtest = pwtestDir();
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry)) {
    console.error(`geometry-probe: playwright-core/chrome not found under ${pwtest}`);
    process.exit(2);
  }
  // biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  mkdirSync(args.screenshotDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  let failures = 0;
  // profileId is the seeded profile the applied stamp must name
  // before measuring (density passes seed dockflow); the signed-in
  // pass seeds nothing, so it measures the account's own shell as-is.
  const passes: { id: string; seed: string | null; signIn: boolean; profileId: string | null }[] = [
    ...args.profiles.map((id) => ({
      id,
      seed: profileSeedSettings(id),
      signIn: false,
      profileId: id,
    })),
    ...(args.profiles.includes('dockflow')
      ? GEOMETRY_DENSITIES.map((density) => ({
          id: `dockflow-${density}`,
          seed: densitySeedSettings('dockflow', density),
          signIn: false,
          profileId: 'dockflow',
        }))
      : []),
    ...(args.signedIn ? [{ id: 'signed-in', seed: null, signIn: true, profileId: null }] : []),
  ];
  try {
    for (const pass of passes) {
      const context = await browser.newContext({
        viewport: { width: 1600, height: 1000 },
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      await page.addInitScript((value: string | null) => {
        // The shell is the surface under test, not the server picker.
        localStorage.setItem('dockflow.remote-servers.startup-dismissed.v1', '1');
        if (value) {
          localStorage.setItem('dockflow-settings:anonymous', value);
          localStorage.setItem('dockflow-settings', value);
        }
      }, pass.seed);
      await page.goto(args.url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
      const dismiss = page.locator('button', { hasText: 'Continue without a server' }).first();
      if ((await dismiss.count().catch(() => 0)) > 0)
        await dismiss.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
      if (pass.signIn) await signInWithTestAccount(page);
      await page
        .locator('[data-shell-region]')
        .first()
        .waitFor({ state: 'attached', timeout: 60_000 });
      if (pass.profileId) await waitForSeededProfileApplied(page, pass.id, pass.profileId);
      const input = await collectStableInput(page);
      if (!input) throw new Error(`geometry-probe ${pass.id}: shell never became measurable`);
      const shot = path.join(args.screenshotDir, `${pass.id}.png`);
      await page.screenshot({ path: shot });
      if (!reportResult(pass.id, input, shot)) failures++;
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(
    `geometry-probe: ${passes.length - failures}/${passes.length} profiles pass, screenshots in ${args.screenshotDir}`,
  );
  if (failures) process.exit(1);
}
