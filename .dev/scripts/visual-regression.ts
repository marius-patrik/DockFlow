/**
 * Visual regression (.agents/notes/plans/autonomy.md phase 2 item 8;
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
import { deflateSync, inflateSync } from 'node:zlib';
import { seedCoachMarksSeen } from './seed-coach-marks-seen';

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

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodePng(bytes: Uint8Array): PngImage {
  if (bytes.length < 8 || PNG_SIGNATURE.some((v, i) => bytes[i] !== v))
    throw new Error('not a PNG file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  const idat: Uint8Array[] = [];
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? -1;
      interlace = data[12] ?? 0;
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const channels = CHANNELS[colorType];
  if (!width || !height || channels === undefined)
    throw new Error(`unsupported PNG colour type ${colorType}`);
  if (bitDepth !== 8) throw new Error(`unsupported PNG bit depth ${bitDepth} (8 only)`);
  if (interlace !== 0) throw new Error('interlaced PNG not supported');
  const raw = inflateSync(Buffer.concat(idat.map((d) => Buffer.from(d))));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error('truncated PNG pixel data');
  const unfiltered = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = y > 0 ? unfiltered.subarray((y - 1) * stride, y * stride) : null;
    const out = unfiltered.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? (out[x - channels] ?? 0) : 0;
      const up = prev ? (prev[x] ?? 0) : 0;
      const upLeft = prev && x >= channels ? (prev[x - channels] ?? 0) : 0;
      const value = row[x] ?? 0;
      out[x] =
        filter === 0
          ? value
          : filter === 1
            ? value + left
            : filter === 2
              ? value + up
              : filter === 3
                ? value + ((left + up) >> 1)
                : filter === 4
                  ? value + paeth(left, up, upLeft)
                  : (() => {
                      throw new Error(`unsupported PNG filter ${filter}`);
                    })();
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const src = i * channels;
    const dst = i * 4;
    if (channels === 1) {
      data[dst] = data[dst + 1] = data[dst + 2] = unfiltered[src] ?? 0;
      data[dst + 3] = 255;
    } else if (channels === 2) {
      data[dst] = data[dst + 1] = data[dst + 2] = unfiltered[src] ?? 0;
      data[dst + 3] = unfiltered[src + 1] ?? 255;
    } else {
      data[dst] = unfiltered[src] ?? 0;
      data[dst + 1] = unfiltered[src + 1] ?? 0;
      data[dst + 2] = unfiltered[src + 2] ?? 0;
      data[dst + 3] = channels === 4 ? (unfiltered[src + 3] ?? 255) : 255;
    }
  }
  return { width, height, data };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function encodePng(image: PngImage): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, image.width);
  view.setUint32(4, image.height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = image.width * 4;
  const raw = new Uint8Array(image.height * (stride + 1));
  for (let y = 0; y < image.height; y++)
    raw.set(image.data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return Buffer.concat([
    Buffer.from(PNG_SIGNATURE),
    Buffer.from(chunk('IHDR', ihdr)),
    Buffer.from(chunk('IDAT', deflateSync(raw))),
    Buffer.from(chunk('IEND', new Uint8Array(0))),
  ]);
}

export function diffPng(baseline: PngImage, current: PngImage): VisualDiff {
  if (baseline.width !== current.width || baseline.height !== current.height)
    throw new Error(
      `size mismatch: baseline ${baseline.width}x${baseline.height}, current ${current.width}x${current.height}`,
    );
  let changed = 0;
  let maxDelta = 0;
  let minX = baseline.width;
  let minY = baseline.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < baseline.height; y++) {
    for (let x = 0; x < baseline.width; x++) {
      const i = (y * baseline.width + x) * 4;
      let delta = 0;
      for (let c = 0; c < 4; c++)
        delta = Math.max(delta, Math.abs((baseline.data[i + c] ?? 0) - (current.data[i + c] ?? 0)));
      if (delta > maxDelta) maxDelta = delta;
      if (delta > 0) {
        changed++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const total = baseline.width * baseline.height;
  return {
    width: baseline.width,
    height: baseline.height,
    changedPixels: changed,
    totalPixels: total,
    changedRatio: total ? changed / total : 0,
    maxChannelDelta: maxDelta,
    bounds:
      changed === 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}

/** Drift measurement for one surface: exact counts, no budget. */
export function visualReport(diff: VisualDiff): string {
  const pct = (diff.changedRatio * 100).toFixed(3);
  return `${diff.changedPixels}/${diff.totalPixels} pixels changed (${pct}%), max channel delta ${diff.maxChannelDelta}${diff.bounds ? `, bounds ${diff.bounds.x},${diff.bounds.y} ${diff.bounds.width}x${diff.bounds.height}` : ''}`;
}

/** Diff visualisation: changed pixels red over a dimmed current frame. */
export function diffImage(baseline: PngImage, current: PngImage): PngImage {
  const data = new Uint8Array(current.data.length);
  for (let i = 0; i < current.data.length; i += 4) {
    let delta = 0;
    for (let c = 0; c < 4; c++)
      delta = Math.max(delta, Math.abs((baseline.data[i + c] ?? 0) - (current.data[i + c] ?? 0)));
    if (delta > 0) {
      data[i] = 255;
      data[i + 3] = 255;
    } else {
      const grey =
        ((current.data[i] ?? 0) + (current.data[i + 1] ?? 0) + (current.data[i + 2] ?? 0)) / 6;
      data[i] = data[i + 1] = data[i + 2] = grey;
      data[i + 3] = 255;
    }
  }
  return { width: current.width, height: current.height, data };
}

/** Fraction of pixels sharing the most common colour; ~1 = blank frame. */
export function dominantColourRatio(image: PngImage): number {
  const counts = new Map<number, number>();
  let best = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const key =
      ((image.data[i] ?? 0) << 24) |
      ((image.data[i + 1] ?? 0) << 16) |
      ((image.data[i + 2] ?? 0) << 8) |
      (image.data[i + 3] ?? 0);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (count > best) best = count;
  }
  const total = image.width * image.height;
  return total ? best / total : 1;
}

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
 * Anonymous settings mirror seeding one built-in profile as the active
 * stack, so the shell renders that profile signed-out. Written to both
 * the account-scoped anonymous key and the legacy unkeyed copy the
 * loader still reads signed-out.
 */
export function profileSeedSettings(profileId: string): string {
  return JSON.stringify({
    values: {
      'appearance.profileState': {
        activeProfileId: profileId,
        stack: VISUAL_LAYER_KINDS.map((kind) => ({ profileId, kind, enabled: true })),
        userProfiles: [],
        base: {},
        settingsByProfile: {},
      },
    },
    updatedAt: null,
  });
}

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

export function switchTourSteps(
  profileIds: readonly string[] = VISUAL_PROFILE_IDS,
): SwitchTourStep[] {
  const fontSize = (index: number) => 13 + index;
  const forward = profileIds.map((profileId, index) => ({
    profileId,
    lap: 'forward' as const,
    editorFontSize: fontSize(index),
    screenshot: `.dev/tests/visual/switch-tour/forward-${profileId}.png`,
  }));
  const reverse = [...profileIds].reverse().map((profileId) => ({
    profileId,
    lap: 'reverse' as const,
    editorFontSize: fontSize(profileIds.indexOf(profileId)),
    screenshot: `.dev/tests/visual/switch-tour/reverse-${profileId}.png`,
  }));
  return [...forward, ...reverse];
}

/** Seed: first profile active, every bucket holding its own tweak. */
export function switchTourSeedSettings(profileIds: readonly string[] = VISUAL_PROFILE_IDS): string {
  const first = profileIds[0] ?? 'dockflow';
  const settingsByProfile: Record<string, Record<string, unknown>> = {};
  profileIds.forEach((profileId, index) => {
    settingsByProfile[profileId] = { 'editor.fontSize': 13 + index };
  });
  return JSON.stringify({
    values: {
      'editor.fontSize': 13,
      'appearance.profileState': {
        activeProfileId: first,
        stack: VISUAL_LAYER_KINDS.map((kind) => ({ profileId: first, kind, enabled: true })),
        userProfiles: [],
        base: {},
        settingsByProfile,
      },
    },
    updatedAt: null,
  });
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

export function switchTourVerdict(
  steps: SwitchTourStep[],
  observations: SwitchTourObservation[],
): { ok: boolean; detail: string } {
  if (observations.length !== steps.length)
    return {
      ok: false,
      detail: `switch tour observed ${observations.length}/${steps.length} stops`,
    };
  for (const [index, step] of steps.entries()) {
    const seen = observations[index];
    if (!seen || seen.profileId !== step.profileId || seen.lap !== step.lap)
      return {
        ok: false,
        detail: `switch tour stop ${index} is not ${step.lap} ${step.profileId}`,
      };
    if (seen.activeProfileId !== step.profileId)
      return {
        ok: false,
        detail: `${step.lap} ${step.profileId}: active card is ${seen.activeProfileId ?? 'none'}`,
      };
    if (seen.editorFontSize !== step.editorFontSize)
      return {
        ok: false,
        detail: `${step.lap} ${step.profileId}: editor.fontSize ${seen.editorFontSize ?? 'missing'} != seeded tweak ${step.editorFontSize}`,
      };
    if (seen.dominantRatio > BLANK_FRAME_RATIO)
      return { ok: false, detail: `${step.lap} ${step.profileId}: screenshot frame is blank` };
  }
  return {
    ok: true,
    detail: `switch tour ${steps.length} stops: every profile active on click, tweaks restored both laps, frames non-blank`,
  };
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

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
async function launchBrowser(): Promise<any> {
  const { pwtestDir, resolveChromeBin } = await import('./chrome-bin');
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
  const { pwtestDir, resolveChromeBin } = await import('./chrome-bin');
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
