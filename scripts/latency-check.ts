/**
 * Interaction latency + load check (IMPROVEMENTS P0 #3): headless
 * medians for palette keystroke→paint, tab switch and panel open
 * against PERF_BUDGET.latencyMs, plus shell load timing against
 * PERF_BUDGET.latencyMs.shellInteractive. Run by `bun run verify` headless
 * section. Dev server + shared VM inflate timings, so the gate fails
 * only past 4x budget (regression), while every run reports the real
 * numbers. A missing measurement target is a failure, never a fast
 * sample: targets are the default pinned panels by their current
 * user-visible titles (Explorer, Appearance).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateLatencyBudget } from '../src/lib/perf-budget/evaluate-latency-budget';
import { sumLayoutShift } from '../src/lib/perf-budget/sum-layout-shift';
import { latencyMedian } from '../src/lib/perf/latency-median';
import { latencyVerdict } from '../src/lib/perf/latency-verdict';
import { pwtestDir, resolveChromeBin } from './chrome-bin';
import { PERF_BUDGET } from './perf-budget';

const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
const pwtest = pwtestDir();
const chrome = resolveChromeBin();
const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
if (!chrome || !existsSync(playwrightEntry)) {
  console.error(`latency-check: playwright-core/chrome not found under ${pwtest}`);
  process.exit(2);
}
// biome-ignore lint/suspicious/noExplicitAny: external test tool, no repo types
const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;

let failures = 0;
function report(name: string, samples: number[], budgetMs: number) {
  const verdict = latencyVerdict(samples, budgetMs);
  if (verdict === 'fail') failures++;
  const med = latencyMedian(samples);
  console.log(
    `${verdict === 'fail' ? 'FAIL' : verdict === 'warn' ? 'warn' : 'ok  '} latency ${name} — ` +
      (Number.isFinite(med)
        ? `median ${med.toFixed(1)}ms (budget ${budgetMs}ms, samples ${samples
            .map((s) => s.toFixed(0))
            .join('/')})`
        : 'no samples (measurement target not found)'),
  );
}

const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.setDefaultTimeout(60_000);
  const navStart = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  // Shell interactive (UX §10): first shell region painted and
  // answering input — proxied by the statusbar/titlebar mounting.
  await page.waitForSelector('[data-shell-region]', { timeout: 60_000 }).catch(() => undefined);
  report('shell interactive', [Date.now() - navStart], PERF_BUDGET.latencyMs.shellInteractive);
  await page.evaluate(() => {
    const w = window as unknown as { __dockflowCls: { value: number; hadRecentInput: boolean }[] };
    w.__dockflowCls = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
        w.__dockflowCls.push({ value: shift.value, hadRecentInput: shift.hadRecentInput });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.waitForTimeout(3000);

  // Load: navigation timing + transferred resource bytes, so a load
  // regression reports beside the interaction numbers it causes.
  const load = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const bytes = (match: (name: string) => boolean) =>
      resources
        .filter((entry) => match(entry.name))
        .reduce((sum, entry) => sum + (entry.transferSize || entry.encodedBodySize || 0), 0);
    return {
      domContentLoadedMs: nav ? nav.domContentLoadedEventEnd - nav.startTime : Number.NaN,
      loadMs: nav ? nav.loadEventEnd - nav.startTime : Number.NaN,
      jsBytes: bytes((name) => name.endsWith('.js')),
      cssBytes: bytes((name) => name.endsWith('.css')),
      resourceCount: resources.length,
    };
  });
  console.log(
    `load shell — domContentLoaded ${load.domContentLoadedMs.toFixed(0)}ms, ` +
      `load ${load.loadMs.toFixed(0)}ms, JS ${Math.round(load.jsBytes / 1024)} kB, ` +
      `CSS ${Math.round(load.cssBytes / 1024)} kB, ${load.resourceCount} resources`,
  );
  report('shell load', [load.domContentLoadedMs], PERF_BUDGET.latencyMs.shellInteractive);

  // Measure click → second animation frame (paint) in-page. A missing
  // target yields NaN, which the verdict fails — never a no-op paint.
  const measureClick = (label: string) =>
    page
      .evaluate(async (ariaLabel: string) => {
        const target = document.querySelector<HTMLButtonElement>(
          `button[aria-label="${ariaLabel}"]`,
        );
        if (!target) return Number.NaN;
        const start = performance.now();
        target.click();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return performance.now() - start;
      }, label)
      .catch(() => Number.NaN);

  // Panel open: pinned Explorer button (first open may compile in dev).
  const panelSamples: number[] = [];
  for (let i = 0; i < 3; i++) {
    panelSamples.push(await measureClick('Explorer'));
    await page.waitForTimeout(600);
  }
  report('panel open', panelSamples, PERF_BUDGET.latencyMs.panelOpen);

  // Tab switch: Explorer <-> Appearance, both default-pinned.
  await measureClick('Appearance');
  await page.waitForTimeout(800);
  const tabSamples: number[] = [];
  for (const label of ['Explorer', 'Appearance', 'Explorer', 'Appearance', 'Explorer']) {
    tabSamples.push(await measureClick(label));
    await page.waitForTimeout(300);
  }
  report('tab switch', tabSamples, PERF_BUDGET.latencyMs.tabSwitch);

  // Palette keystroke: Ctrl+K opens, typing filters → paint. Measured
  // in-page (native value setter + input event) so playwright transport
  // overhead stays out of the number.
  await page.mouse.click(800, 500);
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(1500);
  const keySamples: number[] = [];
  for (const value of ['f', 'fi', 'fil', 'file', 'files']) {
    keySamples.push(
      await page
        .evaluate(async (next: string) => {
          const input = document.querySelector<HTMLInputElement>(
            'input[placeholder^="Search files"], [cmdk-input]',
          );
          if (!input) return Number.NaN;
          const start = performance.now();
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
          setter?.call(input, next);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
          return performance.now() - start;
        }, value)
        .catch(() => Number.NaN),
    );
    await page.waitForTimeout(200);
  }
  report(
    'palette keystroke',
    keySamples,
    PERF_BUDGET.latencyMs.paletteKeystroke,
  );
  // CLS on panel opens (UX §10): user-input shifts excluded by spec.
  const clsEntries = await page
    .evaluate(
      () =>
        (window as unknown as { __dockflowCls?: { value: number; hadRecentInput: boolean }[] })
          .__dockflowCls ?? [],
    )
    .catch(() => []);
  const cls = sumLayoutShift(clsEntries);
  const clsVerdict = evaluateLatencyBudget(cls, PERF_BUDGET.cls);
  if (clsVerdict === 'fail') failures++;
  console.log(
    `${clsVerdict === 'fail' ? 'FAIL' : clsVerdict === 'warn' ? 'warn' : 'ok  '} cls panel opens — ${cls.toFixed(3)} (budget ${PERF_BUDGET.cls})`,
  );
} finally {
  await browser.close();
}
if (failures) process.exit(1);
console.log('latency-check: within regression gate (4x budget)');
