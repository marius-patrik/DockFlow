/**
 * Interaction latency check (IMPROVEMENTS P0 #3): headless medians for
 * palette keystroke→paint, tab switch and panel open against
 * PERF_BUDGET.latencyMs. Run by `bun run verify` headless section.
 * Dev server + shared VM inflate timings, so the gate fails only past
 * 4x budget (regression), while every run reports the real numbers.
 */
import { existsSync, globSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PERF_BUDGET } from './perf-budget';

const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
const pwtest = process.env.DOCKFLOW_PWTEST ?? path.join(homedir(), 'workspace/tools/pwtest');
const chrome = globSync(
  'chrome-headless-shell/*/chrome-headless-shell-linux64/chrome-headless-shell',
  { cwd: pwtest },
)[0];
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
  const over = med > budgetMs;
  const egregious = med > budgetMs * 4;
  if (egregious) failures++;
  console.log(
    `${egregious ? 'FAIL' : over ? 'warn' : 'ok  '} latency ${name} — median ${med.toFixed(1)}ms ` +
      `(budget ${budgetMs}ms, samples ${samples.map((s) => s.toFixed(0)).join('/')})`,
  );
}

const browser = await chromium.launch({
  executablePath: path.join(pwtest, chrome),
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.setDefaultTimeout(60_000);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForTimeout(3000);

  // Measure click/keydown → second animation frame (paint) in-page.
  const measure = (action: string) =>
    page.evaluate(async (code: string) => {
      const start = performance.now();
      // biome-ignore lint/security/noGlobalEval: fixed measurement snippets below
      const result = eval(code);
      if (typeof result === 'number' && Number.isNaN(result)) return Number.NaN;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return performance.now() - start;
    }, action);

  // Pinned panel buttons carry their label as text, not aria-label
  // (the old aria-label selectors matched nothing and measured empty
  // frames). A missing button yields NaN, which report() fails.
  const clickPanel = (label: string) =>
    measure(
      `(() => { const b = [...document.querySelectorAll('button')]` +
        `.find((el) => el.textContent.trim() === '${label}');` +
        ` if (!b) return Number.NaN; b.click(); })()`,
    ).catch(() => Number.NaN);

  // Warm-up (unmeasured): first open lazy-compiles panel chunks in
  // dev; budgets are steady-state (panel open from prefetched chunk,
  // tab switch), so compile time must not pollute the medians.
  await clickPanel('Explorer');
  await page.waitForTimeout(2000);
  await clickPanel('Settings');
  await page.waitForTimeout(2000);
  await clickPanel('Explorer');
  await page.waitForTimeout(1000);

  // Panel open: pinned button for a warm panel.
  const panelSamples: number[] = [];
  for (const label of ['Settings', 'Explorer', 'Settings']) {
    panelSamples.push(await clickPanel(label));
    await page.waitForTimeout(600);
  }
  report('panel open', panelSamples.filter(Number.isFinite), PERF_BUDGET.latencyMs.panelOpen);

  // Tab switch: Explorer <-> Settings pinned buttons once both are open.
  await clickPanel('Explorer');
  await page.waitForTimeout(800);
  const tabSamples: number[] = [];
  for (const label of ['Explorer', 'Settings', 'Explorer', 'Settings', 'Explorer']) {
    tabSamples.push(await clickPanel(label));
    await page.waitForTimeout(300);
  }
  report('tab switch', tabSamples.filter(Number.isFinite), PERF_BUDGET.latencyMs.tabSwitch);

  // Palette keystroke: Ctrl+K opens, typing filters → paint. Measured
  // in-page (native value setter + input event) so playwright transport
  // overhead stays out of the number.
  await page.mouse.click(800, 500);
  await page.keyboard.press('Control+k');
  // First open lazy-compiles the palette chunk in dev; wait for the
  // input itself, not a fixed delay. Absence still fails below.
  await page
    .waitForSelector('input[placeholder^="Search files"], [cmdk-input]', { timeout: 30_000 })
    .catch(() => undefined);
  // Warm-up keystroke (unmeasured): first filter builds search indexes.
  await page.keyboard.type('x');
  await page.waitForTimeout(1500);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(800);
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
} finally {
  await browser.close();
}
if (failures) process.exit(1);
console.log('latency-check: within regression gate (4x budget)');
