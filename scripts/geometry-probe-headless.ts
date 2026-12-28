/**
 * Headless geometry assertions (STYLING-ENGINE §C/§Y): for every
 * built-in profile (or one `--profile <id>`), seed the profile into
 * the anonymous settings mirror the way visual-regression does,
 * collect live shell rects the same way the edit-mode overlay does,
 * run the shared probe engine, fail on any `fail` measurement
 * (junction spacing, dock offset, rail pitch, min target) in any
 * profile. Usage: bun scripts/geometry-probe-headless.ts [DOCKFLOW_URL] [--profile <id>]
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { measureGeometry } from '../src/lib/geometry-probe/measure-geometry';
import type { ProbeInput } from '../src/lib/geometry-probe/probe-types';
import { summariseMeasurements } from '../src/lib/geometry-probe/summarise-measurements';
import { pwtestDir, resolveChromeBin } from './chrome-bin';
import {
  type ProfileProbeResult,
  profileProbePlan,
  summariseProfileProbes,
} from './geometry-probe-profiles';
import { profileSeedSettings } from './visual-regression';

const args = process.argv.slice(2);
const url =
  args.find((arg) => arg.startsWith('http')) ??
  process.env.DOCKFLOW_URL ??
  'http://127.0.0.1:5173/';
const profiles = profileProbePlan(args);
const pwtest = pwtestDir();
const chrome = resolveChromeBin();
const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
if (!chrome || !existsSync(playwrightEntry)) {
  console.error(`geometry-probe: playwright-core/chrome not found under ${pwtest}`);
  process.exit(2);
}
// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
async function probeProfile(profileId: string): Promise<ProfileProbeResult> {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    await page.addInitScript((seed: string) => {
      localStorage.setItem('dockflow.remote-servers.startup-dismissed.v1', '1');
      localStorage.setItem('dockflow-settings:anonymous', seed);
      localStorage.setItem('dockflow-settings', seed);
    }, profileSeedSettings(profileId));
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    const dismiss = page.locator('button', { hasText: 'Continue without a server' }).first();
    if ((await dismiss.count().catch(() => 0)) > 0)
      await dismiss.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
    await page
      .locator('[data-shell-region]')
      .first()
      .waitFor({ state: 'attached', timeout: 60_000 });
    // Lazy built-in profile layers re-resolve after load; settle before measuring.
    await page.waitForTimeout(1500);
    const input = await collectProbeInput(page);
    const measurements = measureGeometry(input);
    const summary = summariseMeasurements(measurements);
    for (const m of measurements.filter((m) => m.status === 'fail' || m.status === 'warn'))
      console.log(
        `${m.status.toUpperCase()} [${profileId}] ${m.label}: ${m.value} (expected ${m.expected})`,
      );
    console.log(
      `geometry-probe [${profileId}]: ${summary.counts.pass} pass, ${summary.counts.warn} warn, ${summary.counts.fail} fail, ${summary.counts.info} info (${measurements.length} measurements, spacing ${input.spacing}px)`,
    );
    return { profileId, ...summary.counts, measurements: measurements.length };
  } finally {
    await context.close();
  }
}

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
async function collectProbeInput(page: any): Promise<ProbeInput> {
  return (await page.evaluate(() => {
    const num = (name: string, fallback: number) =>
      Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) ||
      fallback;
    const rect = (id: string, label: string, el: Element) => {
      const r = el.getBoundingClientRect();
      return { id, label, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const regions = [...document.querySelectorAll('[data-shell-region]:not([data-shell-element])')]
      .map((container) => {
        const id = container.getAttribute('data-shell-region') ?? 'region';
        return {
          id,
          label: id,
          axis: id === 'sidebar' ? 'y' : 'x',
          // Padding owner is the chrome wrapper, not the inner container.
          rect: rect(
            id,
            id,
            document.querySelector(`[data-shell-region-chrome="${id}"]`) ?? container,
          ),
          elements: [
            ...document.querySelectorAll(`[data-shell-element][data-shell-region="${id}"]`),
          ].map((el) =>
            rect(
              el.getAttribute('data-shell-instance') ?? 'element',
              el.getAttribute('data-shell-element') ?? 'element',
              el,
            ),
          ),
        };
      })
      .filter((r) => r.rect.right > r.rect.left && r.rect.bottom > r.rect.top);
    const main = document.querySelector('.dockflow-main-card');
    const pinnedEl = document.querySelector('[data-pinned-surface]');
    return {
      spacing: num('--shell-spacing', 4),
      mainGap: num('--main-gap', num('--shell-spacing', 4)),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      regions,
      mainCard: main ? rect('main', 'Main card', main) : undefined,
      pinned: pinnedEl
        ? {
            kind: pinnedEl.getAttribute('data-pinned-surface') ?? '',
            rect: rect('pinned', 'Pinned surface', pinnedEl),
            buttons: [...pinnedEl.querySelectorAll('button')].map((b, i) =>
              rect(`pinned-${i}`, b.getAttribute('aria-label') ?? `Pinned ${i + 1}`, b),
            ),
          }
        : undefined,
      dockOffset: 0,
      minTargetSize: num('--min-target-size', 24),
    };
  })) as ProbeInput;
}

try {
  const results: ProfileProbeResult[] = [];
  for (const profileId of profiles) results.push(await probeProfile(profileId));
  const total = summariseProfileProbes(results);
  console.log(
    `geometry-probe: ${results.length} profiles, ${total.pass} pass, ${total.warn} warn, ${total.fail} fail, ${total.info} info (${total.measurements} measurements)`,
  );
  if (!total.ok) process.exit(1);
} finally {
  await browser.close();
}
