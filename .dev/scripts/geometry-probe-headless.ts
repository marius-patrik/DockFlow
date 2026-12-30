/**
 * Headless geometry assertions per profile (STYLING-ENGINE §Y): for
 * every built-in profile (seeded signed-out, same mechanism as
 * .dev/scripts/visual-regression.ts) plus the signed-in default shell,
 * collect live shell rects the same way the edit-mode overlay does,
 * run the shared probe engine, and fail on any `fail` measurement —
 * junction spacing equal to the token, dock offset = the
 * `general.pinnedDockOffset` setting, rail pitch = button + surface
 * gap, min target. A profile that produces no shell junction or
 * main-card inset measurement, or a floating dock / rail without its
 * offset/pitch measurement, fails too: silence is not a pass. A seeded pass waits for the
 * applied-profile stamp naming its profile before measuring (and
 * throws on timeout), so a profile still rendering the pre-load
 * default look is never measured as that profile. One screenshot per
 * profile lands in the screenshot dir as evidence.
 *
 * Usage: bun .dev/scripts/geometry-probe-headless.ts [DOCKFLOW_URL]
 *        [--profile <id>]... [--screenshot-dir <dir>] [--no-signed-in]
 */
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  EMPTY_PROFILE_STATE,
  expandedProfileStack,
  resolveStack,
} from '../../packages/client/src/lib/theme-stack';
import { measureGeometry } from '../../packages/lib/src/geometry-probe/measure-geometry';
import type {
  ProbeInput,
  ProbeMeasurement,
} from '../../packages/lib/src/geometry-probe/probe-types';
import {
  type ProbeSummary,
  summariseMeasurements,
} from '../../packages/lib/src/geometry-probe/summarise-measurements';
import { pwtestDir, resolveChromeBin } from './chrome-bin';
import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';
import { profileSeedSettings, VISUAL_PROFILE_IDS } from './visual-regression';

/** Every built-in profile, pinned to the resourcepacks by unit test. */
export const GEOMETRY_PROFILE_IDS = VISUAL_PROFILE_IDS;

/** Densities asserted on the default profile beyond its comfortable pass. */
export const GEOMETRY_DENSITIES = ['compact', 'spacious'] as const;

/** Profile seed with an explicit density choice layered in. The seed
 * carries the profile's resolved stack as its base, exactly like a
 * real activation record, so the density value reads as a proven
 * user tweak over the profile rather than an unproven leftover. */
export function densitySeedSettings(profileId: string, density: string): string {
  const seed = JSON.parse(profileSeedSettings(profileId)) as {
    values: Record<string, unknown>;
    updatedAt: null;
  };
  const state = seed.values['appearance.profileState'] as Record<string, unknown>;
  state.base = resolveStack({
    ...EMPTY_PROFILE_STATE,
    stack: expandedProfileStack(EMPTY_PROFILE_STATE, profileId),
  });
  seed.values['appearance.density'] = density;
  return JSON.stringify(seed);
}

export interface GeometryArgs {
  url: string;
  profiles: string[];
  screenshotDir: string;
  signedIn: boolean;
}

export function parseGeometryArgs(argv: string[]): GeometryArgs {
  const profiles: string[] = [];
  let url: string | undefined;
  let screenshotDir = path.join(tmpdir(), 'dockflow-geometry-profiles');
  let signedIn = true;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--profile') profiles.push(...(argv[++i] ?? '').split(',').filter(Boolean));
    else if (arg === '--screenshot-dir') screenshotDir = argv[++i] ?? screenshotDir;
    else if (arg === '--no-signed-in') signedIn = false;
    else if (!arg.startsWith('--')) url = arg;
    else throw new Error(`geometry-probe: unknown argument ${arg}`);
  }
  const unknown = profiles.filter(
    (id) => !(GEOMETRY_PROFILE_IDS as readonly string[]).includes(id),
  );
  if (unknown.length)
    throw new Error(
      `geometry-probe: unknown profile ${unknown.join(', ')}; known: ${GEOMETRY_PROFILE_IDS.join(', ')}`,
    );
  return {
    url: url ?? process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/',
    profiles: profiles.length ? profiles : [...GEOMETRY_PROFILE_IDS],
    screenshotDir,
    signedIn,
  };
}

export interface GeometryProfileResult {
  profileId: string;
  measurements: ProbeMeasurement[];
  summary: ProbeSummary;
  /** Assertion failures beyond the engine's own `fail` measurements. */
  problems: string[];
  ok: boolean;
}

/**
 * Engine verdict plus coverage: the named §Y assertions must actually
 * have run for this profile's surfaces, not silently skipped.
 */
export function evaluateProfileGeometry(
  profileId: string,
  input: ProbeInput,
): GeometryProfileResult {
  const measurements = measureGeometry(input);
  const summary = summariseMeasurements(measurements);
  const problems: string[] = [];
  const kinds = new Set(measurements.map((m) => m.kind));
  if (measurements.length === 0) problems.push('no measurements collected');
  // Shell spacing is the assertion: a rail pitch alone (or a dock
  // offset alone) never proves the chrome junctions sit on the token,
  // and a missing main card / main inset means the card junction went
  // unmeasured. Silence on any of these is a failure, not a pass.
  if (!Number.isFinite(input.spacing) || input.spacing <= 0)
    problems.push(`shell spacing token unobserved (${input.spacing}px)`);
  if (input.regions.length === 0) problems.push('no shell regions collected');
  if (!kinds.has('region-inset') && !kinds.has('sibling-gap'))
    problems.push('no shell junction spacing measurement (region inset or sibling gap)');
  if (!input.mainCard) problems.push('main card not collected');
  else if (!kinds.has('main-inset'))
    problems.push('main card present but no main-inset measurement');
  if (input.pinned?.kind === 'dock-floating' && !kinds.has('dock-offset'))
    problems.push('floating dock present but no dock-offset measurement');
  if ((input.pinned?.buttons.length ?? 0) >= 2 && !kinds.has('rail-pitch'))
    problems.push('pinned rail present but no rail-pitch measurement');
  return {
    profileId,
    measurements,
    summary,
    problems,
    ok: summary.counts.fail === 0 && problems.length === 0,
  };
}

/** Live rect collection, mirroring GeometryProbeOverlay.collectProbeInput. */
function collectInputInPage(): ProbeInput {
  // Derived tokens compute to token streams (`round(calc(...))`,
  // `max(var(...), 4px)`), not px: resolve through layout. 0 is a
  // real value (flush profiles pin --main-inset: 0).
  const num = (name: string, fallback: number) => {
    if (!getComputedStyle(document.documentElement).getPropertyValue(name).trim()) return fallback;
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:var(${name});height:0;`;
    document.body.appendChild(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return Number.isFinite(width) ? width : fallback;
  };
  const rect = (id: string, label: string, el: Element) => {
    const r = el.getBoundingClientRect();
    return { id, label, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const spacing = num('--shell-spacing', 4);
  const regions = [...document.querySelectorAll('[data-shell-region]:not([data-shell-element])')]
    .map((container) => {
      const id = container.getAttribute('data-shell-region') ?? 'region';
      return {
        id,
        label: id,
        axis: id === 'sidebar' ? ('y' as const) : ('x' as const),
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
  const pinnedKind = pinnedEl?.getAttribute('data-pinned-surface') ?? '';
  const dockOffset = Number.parseFloat(pinnedEl?.getAttribute('data-dock-offset') ?? '');
  return {
    spacing,
    mainGap: num('--main-gap', spacing),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    regions,
    mainCard: main ? rect('main', 'Main card', main) : undefined,
    pinned: pinnedEl
      ? {
          kind: pinnedKind,
          rect: rect('pinned', 'Pinned surface', pinnedEl),
          // Pinned-app buttons only: start/account/settings/omnibar
          // controls share the surface but not the rail pitch.
          buttons: [...pinnedEl.querySelectorAll('[data-ctx-panel-id]')].map((b, i) =>
            rect(`pinned-${i}`, b.getAttribute('aria-label') ?? `Pinned ${i + 1}`, b),
          ),
          gap: num(pinnedKind === 'dock-floating' ? '--dock-gap' : '--activitybar-gap', spacing),
        }
      : undefined,
    dockOffset: Number.isFinite(dockOffset) ? dockOffset : undefined,
    minTargetSize: num('--min-target-size', 24),
  };
}

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
type Page = any;

async function signInWithTestAccount(page: Page): Promise<void> {
  const signIn = page.locator('button', { hasText: 'Sign in' }).first();
  if ((await signIn.count().catch(() => 0)) === 0) return;
  await signIn.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
  const email = page.locator('#auth-email');
  const shown = await email
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  if (!shown) return;
  await email.fill(E2E_EMAIL);
  await page.locator('#auth-password').fill(E2E_PASSWORD);
  await page
    .locator('button[type="submit"]')
    .first()
    .click()
    .catch(() => undefined);
  await page.waitForTimeout(3000);
}

/**
 * A seeded profile renders the default look until its lazy layer
 * documents load and applySettings re-resolves; networkidle plus the
 * stability reads below can settle on that wrong profile silently
 * (same failure visual-regression's capture gate closes). Wait for
 * the applied stamp naming the seeded profile, and fail the pass
 * plainly if it never lands.
 */
export async function waitForSeededProfileApplied(
  page: Page,
  passId: string,
  profileId: string,
  timeoutMs = 60_000,
): Promise<void> {
  try {
    await page.waitForFunction(
      (expected: string) =>
        document.documentElement.dataset.activeProfile === expected &&
        document.documentElement.dataset.profileApplied === 'true',
      profileId,
      { timeout: timeoutMs },
    );
  } catch {
    const stamp = await page
      .evaluate(() => ({
        activeProfile: document.documentElement.dataset.activeProfile ?? null,
        profileApplied: document.documentElement.dataset.profileApplied ?? null,
      }))
      .catch(() => ({ activeProfile: null, profileApplied: null }));
    throw new Error(
      `geometry-probe ${passId}: seeded profile ${profileId} not applied within ${Math.round(timeoutMs / 1000)}s (data-active-profile=${stamp.activeProfile ?? 'unset'}, data-profile-applied=${stamp.profileApplied ?? 'unset'}); refusing to measure the wrong profile`,
    );
  }
}

/**
 * Lazy profile layers + sidebar chunks re-resolve after load: collect
 * until the shell structure (regions, pinned surface, tokens) is
 * stable across two reads, so a half-mounted shell never reads as a
 * profile with no rail.
 */
async function collectStableInput(page: Page): Promise<ProbeInput | undefined> {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  let input: ProbeInput | undefined;
  let lastSignature = '';
  for (let attempt = 0; attempt < 60; attempt++) {
    const next = (await page.evaluate(collectInputInPage).catch(() => undefined)) as
      | ProbeInput
      | undefined;
    if (next) {
      const signature = JSON.stringify([
        next.spacing,
        next.mainGap,
        next.regions.map((r) => [r.id, r.elements.length]),
        next.pinned?.kind ?? null,
        next.pinned?.buttons.length ?? 0,
        Boolean(next.mainCard),
      ]);
      input = next;
      if (signature === lastSignature && next.regions.length + (next.pinned ? 1 : 0) > 0) break;
      lastSignature = signature;
    }
    await page.waitForTimeout(500);
  }
  return input;
}

function reportResult(passId: string, input: ProbeInput, shot: string): boolean {
  const result = evaluateProfileGeometry(passId, input);
  for (const m of result.measurements.filter((m) => m.status === 'fail' || m.status === 'warn'))
    console.log(
      `geometry-probe ${passId}: ${m.status.toUpperCase()} [${m.kind}] ${m.label}: ${m.value} (expected ${m.expected})`,
    );
  for (const problem of result.problems) console.log(`geometry-probe ${passId}: FAIL ${problem}`);
  console.log(
    `geometry-probe ${passId}: ${result.summary.counts.pass} pass, ${result.summary.counts.warn} warn, ${result.summary.counts.fail} fail, ${result.summary.counts.info} info (${result.measurements.length} measurements, spacing ${input.spacing}px, pinned ${input.pinned?.kind ?? 'none'}) screenshot ${shot}`,
  );
  return result.ok;
}

async function main(): Promise<void> {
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

if (import.meta.main) await main();
