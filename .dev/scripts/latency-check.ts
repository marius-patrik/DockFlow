/**
 * Interaction latency + load measurement: headless medians for
 * palette keystroke, tab switch, panel open, shell load, rAF frame
 * gaps and Cumulative Layout Shift. Report only — no latency budget
 * (2026-12-29: budgets are arbitrary numbers; do the best and
 * report the real numbers). A missing measurement target or an
 * unobserved client is a failure, never a fast sample: targets are
 * default pinned panels by panel id (`data-ctx-panel-id`).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { frameTraceStats } from '../../packages/client/src/lib/perf/frame-trace-stats';
import { latencyMedian } from '../../packages/client/src/lib/perf/latency-median';
import {
  type LayoutShiftEntry,
  sumLayoutShift,
} from '../../packages/client/src/lib/perf/sum-layout-shift';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';
import { summariseLatencySamples } from './summarise-latency-samples';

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
function report(name: string, samples: number[]) {
  // Every planned sample must land: a median over the survivors would
  // hide a missing target, an unrendered panel or a dropped keystroke.
  const summary = summariseLatencySamples(samples);
  if (!summary.ok) failures++;
  console.log(
    `${summary.ok ? 'ok  ' : 'FAIL'} latency ${name} — ` +
      (summary.observed > 0
        ? `median ${summary.medianMs.toFixed(1)}ms (samples ${samples.map((s) => s.toFixed(0)).join('/')}` +
          `${summary.ok ? '' : `, ${summary.observed}/${summary.total} observed`})`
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
  // Layout-shift observer installed before navigation so shell-load
  // shifts count beside panel-open shifts (TODO row 45). The array
  // stays undefined when the observer cannot run, which fails the
  // check — unobserved never reads as perfectly stable.
  await page.addInitScript(() => {
    const shifts: LayoutShiftEntry[] = [];
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & Partial<LayoutShiftEntry>;
          shifts.push({ value: shift.value ?? 0, hadRecentInput: shift.hadRecentInput ?? false });
        }
      }).observe({ type: 'layout-shift', buffered: true });
      Object.assign(window, { __dockflowLayoutShifts: shifts });
    } catch {
      // No layout-shift support: leave the marker unset (check fails).
    }
  });
  const navStart = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  // Shell interactive (UX §10): first shell region painted and
  // answering input — proxied by the statusbar/titlebar mounting.
  const shellMounted = await page
    .waitForSelector('[data-shell-region]', { timeout: 60_000 })
    .then(() => true)
    .catch(() => false);
  // A shell that never mounts is unobserved, not a fast sample.
  report('shell interactive', [shellMounted ? Date.now() - navStart : Number.NaN]);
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
  report('shell load', [load.domContentLoadedMs]);

  // Default layout collapses the sidebar completely, so the pinned
  // panel buttons the measurements click do not exist until it is
  // expanded, as a user would (desktop verify 2026-12-29).
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(
      (candidate) => candidate.getAttribute('aria-label') === 'Show sidebar',
    );
    button?.click();
  });
  await page.waitForTimeout(1500);

  // Frame-gap recorder for the whole interaction sequence below:
  // load under normal use is the gaps between paints while panels
  // open, tabs switch and the palette filters, not shell timing.
  // Marks segment the trace per transition (UX §9 frame-time trace:
  // panel/tab/menu transitions at 60 fps, reported in verify).
  await page.evaluate(() => {
    const gaps: number[] = [];
    const marks: { name: string; frame: number }[] = [];
    let last = performance.now();
    const tick = (now: number) => {
      gaps.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    Object.assign(window, {
      __dockflowFrameGaps: gaps,
      __dockflowFrameMarks: marks,
      __dockflowMarkFrame: (name: string) => marks.push({ name, frame: gaps.length }),
    });
  });
  const markFrame = (name: string) =>
    page
      .evaluate(
        (mark: string) =>
          (
            window as unknown as { __dockflowMarkFrame?: (name: string) => void }
          ).__dockflowMarkFrame?.(mark),
        name,
      )
      .catch(() => undefined);

  // Measure click → second animation frame (paint) in-page, and only
  // count the sample when the panel actually rendered: its host
  // (`data-panel-id`, panel-registry) is visibly sized and its tab is
  // the selected one. A missing target or a click that paints without
  // opening the panel yields NaN, which fails the check.
  const measureClick = (panelId: string) =>
    page
      .evaluate(async (id: string) => {
        const target = document.querySelector<HTMLElement>(
          `[data-ctx-type="pinned-app"][data-ctx-panel-id="${id}"]`,
        );
        if (!target) return Number.NaN;
        const start = performance.now();
        target.click();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const host = document.querySelector<HTMLElement>(`[data-panel-id="${id}"]`);
        const rect = host?.getBoundingClientRect();
        const rendered =
          host !== null &&
          rect !== undefined &&
          rect.width > 0 &&
          rect.height > 0 &&
          getComputedStyle(host).visibility !== 'hidden' &&
          getComputedStyle(host).display !== 'none';
        const tab = document.querySelector(`[data-ctx-type="tab"][data-ctx-panel-id="${id}"]`);
        const active = tab?.getAttribute('aria-selected') === 'true';
        return rendered && active ? performance.now() - start : Number.NaN;
      }, panelId)
      .catch(() => Number.NaN);

  // Panel open: pinned Explorer button (first open may compile in dev).
  await markFrame('panel-open');
  const panelSamples: number[] = [];
  for (let i = 0; i < 3; i++) {
    panelSamples.push(await measureClick('files'));
    await page.waitForTimeout(600);
  }
  report('panel open', panelSamples);

  // Tab switch: Explorer <-> Appearance, both default-pinned.
  await markFrame('tab-switch');
  await measureClick('appearance');
  await page.waitForTimeout(800);
  const tabSamples: number[] = [];
  for (const label of ['files', 'appearance', 'files', 'appearance', 'files']) {
    tabSamples.push(await measureClick(label));
    await page.waitForTimeout(300);
  }
  report('tab switch', tabSamples);

  // Settings section open (UX §15): Appearance is pinned and carries
  // the Layout/Appearance form sections; switching sections is the
  // same nav -> form render Preferences uses for its sections.
  // Measured click -> second frame, and the sample only counts when
  // aria-current actually moved to the clicked section.
  await measureClick('appearance');
  await page.waitForTimeout(800);
  // Signed-out welcome has no pinned rail: open Appearance through
  // the palette so the section measurement still runs (and fails
  // honestly if the nav never appears).
  const navPresent = await page.evaluate(() =>
    Boolean(document.querySelector('nav[aria-label="Settings sections"]')),
  );
  if (!navPresent) {
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(1200);
    await page.evaluate(() =>
      document.querySelector<HTMLInputElement>('[data-slot="command-input"]')?.focus(),
    );
    await page.keyboard.type('Open Appearance', { delay: 60 });
    await page.waitForTimeout(1200);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2000);
  }
  const sectionSamples: number[] = [];
  for (const label of ['Layout', 'Appearance', 'Layout', 'Appearance', 'Layout']) {
    sectionSamples.push(
      await page
        .evaluate(async (next: string) => {
          const nav = document.querySelector('nav[aria-label="Settings sections"]');
          const target = [...(nav?.querySelectorAll<HTMLElement>('button') ?? [])].find(
            (button) => button.textContent?.trim() === next,
          );
          if (!target) return Number.NaN;
          const start = performance.now();
          target.click();
          // Poll for the section to actually become current (first
          // switch lazy-compiles on a dev server); the sample is the
          // real click-to-current time, NaN only if it never lands.
          for (let waited = 0; waited < 5000; waited += 50) {
            if (target.getAttribute('aria-current') === 'true') return performance.now() - start;
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          return Number.NaN;
        }, label)
        .catch(() => Number.NaN),
    );
    await page.waitForTimeout(300);
  }
  report('settings section open', sectionSamples);

  // Menu transition: right-click opens the context menu (transient
  // layer enter), Escape closes it (exit). Segmented for the §9 trace.
  await markFrame('menu-open');
  await page.mouse.click(800, 500, { button: 'right' });
  await page.waitForTimeout(700);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await markFrame('menu-close');

  // Palette keystroke: Ctrl+K opens, typing filters → paint. Measured
  // in-page (native value setter + input event) so playwright transport
  // overhead stays out of the number.
  await page.mouse.click(800, 500);
  await page.keyboard.press('Control+k');
  // First palette open lazy-compiles its chunk on a dev server.
  await page
    .locator('[data-slot="command-input"]')
    .first()
    .waitFor({ state: 'visible', timeout: 30_000 })
    .catch(() => undefined);
  await page.waitForTimeout(500);
  const keySamples: number[] = [];
  for (const value of ['f', 'fi', 'fil', 'file', 'files']) {
    keySamples.push(
      await page
        .evaluate(async (next: string) => {
          const input = document.querySelector<HTMLInputElement>(
            '[data-slot="command-input"], [cmdk-input]',
          );
          if (!input) return Number.NaN;
          const start = performance.now();
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
          setter?.call(input, next);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
          // The sample counts only when the keystroke actually applied
          // to the palette input; a dropped input event is unobserved.
          return input.value === next ? performance.now() - start : Number.NaN;
        }, value)
        .catch(() => Number.NaN),
    );
    await page.waitForTimeout(200);
  }
  report('palette keystroke', keySamples);

  const gaps: number[] = await page
    .evaluate(
      () => (window as unknown as { __dockflowFrameGaps?: number[] }).__dockflowFrameGaps ?? [],
    )
    .catch(() => [] as number[]);
  if (!gaps.length) failures++;
  const sorted = [...gaps].sort((a, b) => a - b);
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  console.log(
    `${gaps.length ? 'ok  ' : 'FAIL'} frame gaps — ` +
      (gaps.length
        ? `${gaps.length} frames, median ${latencyMedian(gaps).toFixed(1)}ms, ` +
          `p95 ${p95?.toFixed(0)}ms, max ${Math.max(...gaps).toFixed(0)}ms`
        : 'no frames recorded (client unobserved)'),
  );

  // Per-transition frame-time trace (UX §9): each marked segment's
  // gaps summarised — median/p95/max, implied fps, share of frames
  // inside a 60 fps budget. Report only, no budget; a segment with
  // no frames is a failure (transition unobserved).
  const marks: { name: string; frame: number }[] = await page
    .evaluate(
      () =>
        (window as unknown as { __dockflowFrameMarks?: { name: string; frame: number }[] })
          .__dockflowFrameMarks ?? [],
    )
    .catch(() => [] as { name: string; frame: number }[]);
  for (let i = 0; i < marks.length; i++) {
    const mark = marks[i];
    if (!mark) continue;
    const end = marks[i + 1]?.frame ?? gaps.length;
    const stats = frameTraceStats(gaps.slice(mark.frame, end));
    if (stats.frames === 0) failures++;
    console.log(
      `${stats.frames ? 'ok  ' : 'FAIL'} frame trace ${mark.name} — ` +
        (stats.frames
          ? `${stats.frames} frames, median ${stats.medianMs.toFixed(1)}ms, ` +
            `p95 ${stats.p95Ms.toFixed(0)}ms, max ${stats.maxMs.toFixed(0)}ms, ` +
            `${stats.fps.toFixed(0)} fps median, ${Math.round(stats.smoothShare * 100)}% within 60fps`
          : 'no frames recorded (transition unobserved)'),
    );
  }

  const shifts: LayoutShiftEntry[] | null = await page
    .evaluate(
      () =>
        (window as unknown as { __dockflowLayoutShifts?: LayoutShiftEntry[] })
          .__dockflowLayoutShifts ?? null,
    )
    .catch(() => null);
  if (!shifts) failures++;
  const cls = sumLayoutShift(shifts ?? []);
  console.log(
    `${shifts ? 'ok  ' : 'FAIL'} layout shift — ` +
      (shifts
        ? `CLS ${cls.toFixed(3)} (${shifts.filter((shift: LayoutShiftEntry) => !shift.hadRecentInput).length} counted shifts)`
        : 'observer never ran (client unobserved)'),
  );
} finally {
  await browser.close();
}
if (failures) process.exit(1);
console.log('latency-check: measured (report only, no budget)');
