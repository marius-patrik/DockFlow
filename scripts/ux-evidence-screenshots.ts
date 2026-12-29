/**
 * UX evidence screenshots (rows 17/19/21): welcome with sample +
 * import centre, the import dialog, the Help state-matrix gallery,
 * every density, and fractional device-pixel ratios (125%/150%).
 * Usage: bun scripts/ux-evidence-screenshots.ts [url] [--out dir]
 */
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pwtestDir, resolveChromeBin } from './chrome-bin';
import { GEOMETRY_DENSITIES, geometrySeedSettings } from './geometry-probe-headless';

export const UX_EVIDENCE_SHOTS = [
  'welcome-onboarding',
  'import-centre',
  'state-matrix',
  'density-compact',
  'density-comfortable',
  'density-spacious',
  'pixel-125',
  'pixel-150',
] as const;

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
type Page = any;

async function openShell(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  const dismiss = page.locator('button', { hasText: 'Continue without a server' }).first();
  if ((await dismiss.count().catch(() => 0)) > 0)
    await dismiss.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
  await page.locator('[data-shell-region]').first().waitFor({ state: 'attached', timeout: 60_000 });
  await page.waitForTimeout(2500);
}

async function main(): Promise<void> {
  const url = process.argv.find((arg) => arg.startsWith('http')) ?? 'http://127.0.0.1:5173/';
  const outIndex = process.argv.indexOf('--out');
  const out = outIndex >= 0 ? (process.argv[outIndex + 1] ?? '') : '/tmp/dockflow-ux-evidence';
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry)) {
    console.error('ux-evidence: playwright-core/chrome not found');
    process.exit(2);
  }
  // biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  const shots: string[] = [];
  try {
    const capture = async (
      name: string,
      options: { seed?: string; deviceScaleFactor?: number; act?: (page: Page) => Promise<void> },
    ) => {
      const context = await browser.newContext({
        viewport: { width: 1600, height: 1000 },
        reducedMotion: 'reduce',
        deviceScaleFactor: options.deviceScaleFactor ?? 1,
      });
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      await page.addInitScript((value: string | null) => {
        localStorage.setItem('dockflow.remote-servers.startup-dismissed.v1', '1');
        if (value) {
          localStorage.setItem('dockflow-settings:anonymous', value);
          localStorage.setItem('dockflow-settings', value);
        }
      }, options.seed ?? null);
      await openShell(page, url);
      if (options.act) await options.act(page);
      const file = path.join(out, `${name}.png`);
      await page.screenshot({ path: file, fullPage: name === 'state-matrix' });
      shots.push(file);
      console.log(`ux-evidence: ${name} -> ${file}`);
      await context.close();
    };

    await capture('welcome-onboarding', {});
    await capture('import-centre', {
      act: async (page) => {
        const button = page.locator('button', { hasText: 'Import…' }).first();
        await button.evaluate((el: HTMLElement) => el.click());
        await page.waitForTimeout(1000);
      },
    });
    await capture('state-matrix', {
      act: async (page) => {
        await page.keyboard.press('Control+Shift+P').catch(() => undefined);
        await page.waitForTimeout(800);
        await page.keyboard.type('Panel states');
        await page.waitForTimeout(800);
        await page.keyboard.press('Enter');
        await page
          .locator('[data-state-gallery]')
          .waitFor({ state: 'attached', timeout: 30_000 })
          .catch(() => undefined);
        await page.waitForTimeout(1000);
      },
    });
    for (const density of GEOMETRY_DENSITIES) {
      await capture(`density-${density}`, {
        seed: geometrySeedSettings('dockflow', { 'appearance.density': density }),
      });
    }
    await capture('pixel-125', { deviceScaleFactor: 1.25 });
    await capture('pixel-150', { deviceScaleFactor: 1.5 });
  } finally {
    await browser.close();
  }
  console.log(`ux-evidence: ${shots.length} screenshots in ${out}`);
}

if (import.meta.main) await main();
