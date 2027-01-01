/**
 * Visual regression (.agents/requirements/autonomy.md phase 2 item 8;
 * STYLING-ENGINE §Y headless screenshot diff per profile): scoped to
 * shell/design-system surfaces. Captures the signed-out shell plus the
 * shell under every built-in profile (profileState seeded into the
 * anonymous settings mirror before load) at a fixed viewport with
 * chrome-headless-shell and pixel-diffs each against its reviewed
 * baseline in .dev/tests/visual/. Measure-and-report, wired into
 * verify's headless section: exact changed-pixel counts per surface
 * are reported with no pixel budget (a ratio threshold is an arbitrary
 * number, and every UI change legitimately moves pixels); missing
 * baselines, blank frames and capture failures are the failures.
 * Baselines change only through an explicit reviewed update — never
 * auto-accepted:
 *
 *   bun .dev/scripts/visual-regression.ts              compare + report drift
 *   bun .dev/scripts/visual-regression.ts --surface shell-macos
 *   bun .dev/scripts/visual-regression.ts --update --reviewed
 *   bun .dev/scripts/visual-regression.ts --out-dir <dir>
 *     write .current/.diff captures to <dir> instead of
 *     .dev/tests/visual/ (verify.ts passes a temp dir so a verify
 *     run never dirties the tree)
 *   bun .dev/scripts/visual-regression.ts --switch-tour
 *     one session clicks every profile card forward + reverse,
 *     screenshotting each stop to .dev/tests/visual/switch-tour/ and
 *     proving each profile's seeded tweak is restored (TODO row 67)
 *
 * No new dependency: PNG decode/encode is implemented here for the
 * 8-bit non-interlaced colour types Chrome screenshots produce
 * (grey, RGB, grey+alpha, RGBA); anything else fails plainly.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { decodePng } from './decode-png';
import { diffImage } from './diff-image';
import { diffPng } from './diff-png';
import { dominantColourRatio } from './dominant-colour-ratio';
import { encodePng } from './encode-png';
import { profileSeedSettings } from './profile-seed-settings';
import { seedCoachMarksSeen } from './seed-coach-marks-seen';
import { switchTourSeedSettings } from './switch-tour-seed-settings';
import { switchTourSteps } from './switch-tour-steps';
import { switchTourVerdict } from './switch-tour-verdict';
import { visualReport } from './visual-report';

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
async function launchBrowser(): Promise<any> {
  const { pwtestDir } = await import('./pwtest-dir');
  const { resolveChromeBin } = await import('./resolve-chrome-bin');
  const { pathToFileURL } = await import('node:url');
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry))
    throw new Error(`playwright-core/chrome not found under ${pwtestDir()}`);
  // biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  return chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
}

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
async function capture(browser: any, surface: VisualSurface, out: string): Promise<void> {
  const base = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173';
  const page = await (async () => {
    return browser.newPage({
      viewport: { width: surface.width, height: surface.height },
      reducedMotion: 'reduce',
    });
  })();
  try {
    page.setDefaultTimeout(60_000);
    // The shell is the surface under test, not the first-use tour:
    // seed every coach mark seen (anonymous scoped key, as e2e and
    // PR screenshots do) so the tour card never overlays a capture.
    await seedCoachMarksSeen(page);
    const seed = surface.profileId ? profileSeedSettings(surface.profileId) : null;
    await page.addInitScript((value: string | null) => {
      // The shell is the surface under test, not the server picker.
      localStorage.setItem('dockflow.remote-servers.startup-dismissed.v1', '1');
      if (value) {
        localStorage.setItem('dockflow-settings:anonymous', value);
        localStorage.setItem('dockflow-settings', value);
      }
    }, seed);
    await page.goto(new URL(surface.urlPath, base).toString(), {
      waitUntil: 'domcontentloaded',
      timeout: 180_000,
    });
    const dismiss = page.locator('button', { hasText: 'Continue without a server' }).first();
    if ((await dismiss.count().catch(() => 0)) > 0)
      await dismiss.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
    await page
      .locator('[data-shell-region]')
      .first()
      .waitFor({ state: 'attached', timeout: 60_000 });
    // A seeded profile renders the default look until its lazy layer
    // documents load and applySettings re-resolves; networkidle alone
    // screenshots that wrong profile silently. Wait for the applied
    // stamp naming this surface's profile, and fail the capture
    // plainly if it never lands.
    if (surface.profileId) {
      const expectedProfile = surface.profileId;
      try {
        await page.waitForFunction(
          (expected: string) =>
            document.documentElement.dataset.activeProfile === expected &&
            document.documentElement.dataset.profileApplied === 'true',
          expectedProfile,
          { timeout: 60_000 },
        );
      } catch {
        const stamp = await page
          .evaluate(() => ({
            activeProfile: document.documentElement.dataset.activeProfile ?? null,
            profileApplied: document.documentElement.dataset.profileApplied ?? null,
          }))
          .catch(() => ({ activeProfile: null, profileApplied: null }));
        throw new Error(
          `visual-regression: ${surface.id} seeded profile ${expectedProfile} not applied within 60s (data-active-profile=${stamp.activeProfile ?? 'unset'}, data-profile-applied=${stamp.profileApplied ?? 'unset'}); refusing to capture the wrong profile`,
        );
      }
    }
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => undefined);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: out });
  } finally {
    await page.close();
  }
  if (!existsSync(out)) throw new Error(`screenshot failed: ${out} not written`);
}

async function captureSwitchTour(): Promise<{ ok: boolean; detail: string }> {
  const { pwtestDir } = await import('./pwtest-dir');
  const { resolveChromeBin } = await import('./resolve-chrome-bin');
  const { pathToFileURL } = await import('node:url');
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry))
    throw new Error(`playwright-core/chrome not found under ${pwtestDir()}`);
  // biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  const base = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173';
  const steps = switchTourSteps();
  const observations: SwitchTourObservation[] = [];
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(60_000);
    await seedCoachMarksSeen(page);
    await page.addInitScript((value: string) => {
      localStorage.setItem('dockflow.remote-servers.startup-dismissed.v1', '1');
      localStorage.setItem('dockflow-settings:anonymous', value);
      localStorage.setItem('dockflow-settings', value);
    }, switchTourSeedSettings());
    await page.goto(new URL('/', base).toString(), {
      waitUntil: 'domcontentloaded',
      timeout: 180_000,
    });
    const dismiss = page.locator('button', { hasText: 'Continue without a server' }).first();
    if ((await dismiss.count().catch(() => 0)) > 0)
      await dismiss.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
    await page
      .locator('[data-profile-picker]')
      .first()
      .waitFor({ state: 'attached', timeout: 60_000 });
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => undefined);
    for (const step of steps) {
      await page.locator(`[data-profile-picker="${step.profileId}"]`).first().click();
      // Activation is one atomic patch; wait until the card reports
      // active and the settings mirror carries the restored tweak.
      await page
        .waitForFunction(
          (expected: { profileId: string; editorFontSize: number }) => {
            const card = document.querySelector(`[data-profile-picker="${expected.profileId}"]`);
            if (card?.getAttribute('aria-pressed') !== 'true') return false;
            try {
              const raw = localStorage.getItem('dockflow-settings:anonymous');
              const values = raw ? (JSON.parse(raw).values as Record<string, unknown>) : {};
              return values['editor.fontSize'] === expected.editorFontSize;
            } catch {
              return false;
            }
          },
          { profileId: step.profileId, editorFontSize: step.editorFontSize },
          { timeout: 30_000 },
        )
        .catch(() => undefined);
      await page.waitForTimeout(500);
      mkdirSync(path.dirname(step.screenshot), { recursive: true });
      await page.screenshot({ path: step.screenshot });
      const seen = await page.evaluate(() => {
        const active = document.querySelector('[data-profile-picker][aria-pressed="true"]');
        let editorFontSize: number | null = null;
        try {
          const raw = localStorage.getItem('dockflow-settings:anonymous');
          const value = raw ? JSON.parse(raw).values?.['editor.fontSize'] : null;
          editorFontSize = typeof value === 'number' ? value : null;
        } catch {
          editorFontSize = null;
        }
        return {
          activeProfileId: active?.getAttribute('data-profile-picker') ?? null,
          editorFontSize,
        };
      });
      observations.push({
        profileId: step.profileId,
        lap: step.lap,
        activeProfileId: seen.activeProfileId,
        editorFontSize: seen.editorFontSize,
        dominantRatio: dominantColourRatio(decodePng(readFileSync(step.screenshot))),
      });
    }
  } finally {
    await browser.close();
  }
  return switchTourVerdict(steps, observations);
}

export interface PngImage {
  width: number;
  height: number;
  /** RGBA, row-major, 4 bytes per pixel. */
  data: Uint8Array;
}

export interface VisualDiff {
  width: number;
  height: number;
  changedPixels: number;
  totalPixels: number;
  changedRatio: number;
  maxChannelDelta: number;
  /** Bounding box of changed pixels, null when identical. */
  bounds: { x: number; y: number; width: number; height: number } | null;
}

/** A frame whose dominant colour covers this fraction is blank:
 * the shell rendered nothing visible. Defect definition, not a budget. */
export const BLANK_FRAME_RATIO = 0.995;

export const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

export const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

/**
 * Built-in profile ids, pinned to `.data/resourcepacks/<id>/profiles/
 * profile.yaml` by .dev/tests/unit/visual-regression.test.ts (scripts cannot
 * import the yaml-backed theme-stack registry under bun).
 */
export const VISUAL_PROFILE_IDS = [
  'dockflow',
  'vscode',
  'macos',
  'windows',
  'windows-xp',
  'claude',
  'chatgpt',
  'zed',
] as const;

/** Theme layer kinds in manifest stack order (THEME_LAYER_KINDS). */
export const VISUAL_LAYER_KINDS = [
  'layout',
  'color',
  'ui-icons',
  'file-icons',
  'context-menu',
  'keybindings',
  'video',
] as const;

/**
 * Profile switch tour (UX §20 Settings/profiles/themes, TODO row 67):
 * one signed-out session clicks every built-in profile card on the
 * welcome picker forward, then back in reverse, screenshotting each
 * stop. Each profile bucket is seeded with its own editor font size,
 * so the tour proves live that switching is instant (the clicked card
 * becomes active in the same session), reversible (the reverse lap
 * lands back on the first profile) and tweak-preserving (each stop
 * restores exactly its own seeded font size, never a neighbour's).
 */
export interface SwitchTourStep {
  profileId: string;
  lap: 'forward' | 'reverse';
  /** Seeded per-profile tweak the stop must restore. */
  editorFontSize: number;
  screenshot: string;
}

export interface SwitchTourObservation {
  profileId: string;
  lap: 'forward' | 'reverse';
  /** Card reporting aria-pressed after the click. */
  activeProfileId: string | null;
  /** Live editor.fontSize read from the settings mirror after the click. */
  editorFontSize: number | null;
  /** Screenshot frame is a real shell, not a blank/uniform frame. */
  dominantRatio: number;
}

export interface VisualSurface {
  id: string;
  urlPath: string;
  width: number;
  height: number;
  baseline: string;
  profileId?: string;
}

export const VISUAL_SURFACES: VisualSurface[] = [
  {
    id: 'shell-signed-out',
    urlPath: '/',
    width: 1600,
    height: 1000,
    baseline: '.dev/tests/visual/shell-signed-out.png',
  },
  ...VISUAL_PROFILE_IDS.map((profileId) => ({
    id: `shell-${profileId}`,
    urlPath: '/',
    width: 1600,
    height: 1000,
    baseline: `.dev/tests/visual/shell-${profileId}.png`,
    profileId,
  })),
];

if (import.meta.main) {
  if (process.argv.includes('--switch-tour')) {
    const verdict = await captureSwitchTour();
    console.log(`visual-regression: ${verdict.ok ? 'ok' : 'FAIL'} — ${verdict.detail}`);
    process.exit(verdict.ok ? 0 : 1);
  }
  const update = process.argv.includes('--update');
  const reviewed = process.argv.includes('--reviewed');
  if (update && !reviewed) {
    console.error(
      'visual-regression: baseline updates are reviewed changes only — re-run with --update --reviewed after inspecting the diff',
    );
    process.exit(2);
  }
  const surfaceArg = process.argv.indexOf('--surface');
  const only = surfaceArg >= 0 ? process.argv[surfaceArg + 1] : undefined;
  const surfaces = only
    ? VISUAL_SURFACES.filter((surface) => surface.id === only)
    : VISUAL_SURFACES;
  if (surfaces.length === 0) {
    console.error(
      `visual-regression: unknown surface ${only}; known: ${VISUAL_SURFACES.map((s) => s.id).join(', ')}`,
    );
    process.exit(2);
  }
  const outDirArg = process.argv.indexOf('--out-dir');
  const outDir =
    outDirArg >= 0
      ? (process.argv[outDirArg + 1] ?? path.join(tmpdir(), 'dockflow-visual'))
      : path.join(tmpdir(), 'dockflow-visual');
  mkdirSync(outDir, { recursive: true });
  let failures = 0;
  const browser = await launchBrowser();
  try {
    for (const surface of surfaces) {
      const currentPath = path.join(outDir, `${surface.id}.current.png`);
      await capture(browser, surface, currentPath);
      const current = decodePng(readFileSync(currentPath));
      if (update) {
        if (dominantColourRatio(current) > BLANK_FRAME_RATIO) {
          console.error(
            `visual-regression: refusing blank baseline for ${surface.id} — frame is near-uniform (client down or still loading); fix the client, inspect ${currentPath}, retry`,
          );
          failures++;
          continue;
        }
        writeFileSync(surface.baseline, encodePng(current));
        console.log(
          `visual-regression: baseline updated (reviewed) ${surface.baseline} ${current.width}x${current.height}`,
        );
        continue;
      }
      if (!existsSync(surface.baseline)) {
        console.error(
          `visual-regression: FAIL ${surface.id} — no baseline at ${surface.baseline}; capture, inspect ${currentPath}, then --update --reviewed`,
        );
        failures++;
        continue;
      }
      if (dominantColourRatio(current) > BLANK_FRAME_RATIO) {
        console.error(
          `visual-regression: FAIL ${surface.id} — blank frame (client down or still loading); inspect ${currentPath}`,
        );
        failures++;
        continue;
      }
      const baseline = decodePng(readFileSync(surface.baseline));
      const diff = diffPng(baseline, current);
      const diffPath = path.join(outDir, `${surface.id}.diff.png`);
      if (diff.changedPixels > 0) writeFileSync(diffPath, encodePng(diffImage(baseline, current)));
      console.log(
        `visual-regression: ${surface.id} — ${visualReport(diff)}${diff.changedPixels > 0 ? `; see ${currentPath} and ${diffPath}` : ''}`,
      );
    }
  } finally {
    await browser.close();
  }
  process.exit(failures ? 1 : 0);
}
