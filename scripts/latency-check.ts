/**
 * Interaction latency check (IMPROVEMENTS P0 #3): headless medians for
 * palette keystroke→paint, tab switch and panel open against
 * PERF_BUDGET.latencyMs. Run by `bun run verify` headless section.
 * Dev server + shared VM inflate timings, so the gate fails only past
 * 4x budget (regression), while every run reports the real numbers.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateLatencyBudget } from '../src/lib/perf-budget/evaluate-latency-budget';
import { sumLayoutShift } from '../src/lib/perf-budget/sum-layout-shift';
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

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

let failures = 0;
function report(name: string, samples: number[], budgetMs: number) {
  if (samples.length === 0) {
    failures++;
    console.log(`FAIL latency ${name} — no samples (measurement target not found)`);
    return;
  }
  const med = median(samples);
  const verdict = evaluateLatencyBudget(med, budgetMs);
  if (verdict === 'fail') failures++;
  console.log(
    `${verdict === 'fail' ? 'FAIL' : verdict === 'warn' ? 'warn' : 'ok  '} latency ${name} — median ${med.toFixed(1)}ms ` +
      `(budget ${budgetMs}ms, samples ${samples.map((s) => s.toFixed(0)).join('/')})`,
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

  // Measure click/keydown → second animation frame (paint) in-page.
  const measure = (action: string) =>
    page.evaluate(async (code: string) => {
      const start = performance.now();
      // biome-ignore lint/security/noGlobalEval: fixed measurement snippets below
      eval(code);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return performance.now() - start;
    }, action);

  // Panel open: pinned Files button (first open may compile in dev).
  const panelSamples: number[] = [];
  for (let i = 0; i < 3; i++) {
    panelSamples.push(
      await measure(`document.querySelector('button[aria-label="Files"]')?.click()`).catch(
        () => Number.NaN,
      ),
    );
    await page.waitForTimeout(600);
  }
  report('panel open', panelSamples.filter(Number.isFinite), PERF_BUDGET.latencyMs.panelOpen);

  // Tab switch: Files <-> Settings pinned buttons once both are open.
  await measure(`document.querySelector('button[aria-label="Settings"]')?.click()`).catch(
    () => undefined,
  );
  await page.waitForTimeout(800);
  const tabSamples: number[] = [];
  for (const label of ['Files', 'Settings', 'Files', 'Settings', 'Files']) {
    tabSamples.push(
      await measure(`document.querySelector('button[aria-label="${label}"]')?.click()`).catch(
        () => Number.NaN,
      ),
    );
    await page.waitForTimeout(300);
  }
  report('tab switch', tabSamples.filter(Number.isFinite), PERF_BUDGET.latencyMs.tabSwitch);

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
    keySamples.filter(Number.isFinite),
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
