import { describe, expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import type {
  ProbeInput,
  ProbeRect,
} from '../../../packages/client/src/lib/geometry-probe/probe-types';
import { densitySeedSettings } from '../../scripts/density-seed-settings';
import { evaluateProfileGeometry } from '../../scripts/evaluate-profile-geometry';
import { GEOMETRY_DENSITIES, GEOMETRY_PROFILE_IDS } from '../../scripts/geometry-probe-headless';
import { waitForSeededProfileApplied } from '../../scripts/geometry-probe-headless-wait-for-seeded-profile-applied';
import { parseGeometryArgs } from '../../scripts/parse-geometry-args';

const rect = (id: string, left: number, top: number, right: number, bottom: number): ProbeRect => ({
  id,
  label: id,
  left,
  top,
  right,
  bottom,
});

/** A profile shell whose junctions all sit exactly on the token. */
function profileInput(): ProbeInput {
  return {
    spacing: 4,
    mainGap: 4,
    viewport: { width: 1600, height: 1000 },
    regions: [
      {
        id: 'titlebar',
        label: 'titlebar',
        axis: 'x',
        rect: rect('titlebar', 0, 0, 1600, 35),
        elements: [rect('menubar', 4, 4, 104, 31), rect('omnibar', 108, 4, 408, 31)],
      },
    ],
    shellRoot: rect('shell', 0, 0, 1600, 1000),
    mainCard: rect('main', 302, 37, 1598, 998),
    pinned: {
      kind: 'dock-floating',
      rect: rect('dock', 600, 940, 1000, 995),
      buttons: [rect('one', 608, 947, 656, 995), rect('two', 662, 947, 710, 995)],
      gap: 6,
    },
    dockOffset: 5,
    minTargetSize: 24,
  };
}

describe('geometry assertions per profile', () => {
  test('profile list covers every built-in resourcepack', () => {
    const packsDir = path.join(import.meta.dir, '../../../.data/resourcepacks');
    const packIds = readdirSync(packsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect([...GEOMETRY_PROFILE_IDS].sort() as string[]).toEqual(packIds);
  });

  test('a conforming profile passes with every named assertion present', () => {
    const result = evaluateProfileGeometry('macos', profileInput());
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
    const kinds = new Set(result.measurements.map((m) => m.kind));
    expect(kinds.has('shell-inset')).toBe(true);
    expect(kinds.has('sibling-gap')).toBe(true);
    expect(kinds.has('dock-offset')).toBe(true);
    expect(kinds.has('rail-pitch')).toBe(true);
    expect(result.measurements.find((m) => m.kind === 'dock-offset')?.value).toBe(5);
  });

  test('an absent shell root fails coverage, never skips (issue #1824)', () => {
    const input = profileInput();
    input.shellRoot = undefined;
    const result = evaluateProfileGeometry('dockflow', input);
    expect(result.ok).toBe(false);
    expect(result.problems.join(' ')).toContain('shell root not collected');
    expect(result.measurements.some((m) => m.kind === 'shell-inset')).toBe(false);
  });

  test('a floating dock without its offset setting fails coverage', () => {
    const input = profileInput();
    input.dockOffset = undefined;
    const result = evaluateProfileGeometry('macos', input);
    expect(result.ok).toBe(false);
    expect(result.problems.join(' ')).toContain('dock-offset');
  });

  test('a profile with no junction measurement fails coverage', () => {
    const input = profileInput();
    input.regions = [];
    input.pinned = undefined;
    input.mainCard = undefined;
    const result = evaluateProfileGeometry('windows', input);
    expect(result.ok).toBe(false);
    expect(result.problems.length).toBeGreaterThan(0);
  });

  test('a chrome-hidden profile (no shell regions) passes on main-inset + rail coverage', () => {
    // Windows hides titlebar/statusbar/sidebar by design: no junction
    // exists to measure, so main-inset and rail pitch carry coverage.
    // Regions present but unmeasured still fails (below).
    const input = profileInput();
    input.regions = [];
    input.pinned = {
      kind: 'activity-bar-horizontal',
      rect: rect('taskbar', 0, 952, 1600, 1000),
      buttons: [rect('one', 4, 956, 44, 996), rect('two', 48, 956, 88, 996)],
      gap: 4,
    };
    input.dockOffset = undefined;
    const result = evaluateProfileGeometry('windows', input);
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
  });

  test('a missing main card or unobserved spacing token fails coverage', () => {
    const noCard = profileInput();
    noCard.mainCard = undefined;
    const cardResult = evaluateProfileGeometry('dockflow', noCard);
    expect(cardResult.ok).toBe(false);
    expect(cardResult.problems.join(' ')).toContain('main card not collected');

    const noToken = profileInput();
    noToken.spacing = 0;
    const tokenResult = evaluateProfileGeometry('dockflow', noToken);
    expect(tokenResult.ok).toBe(false);
    expect(tokenResult.problems.join(' ')).toContain('spacing token unobserved');
  });

  test('a main card far from every window edge fails main-inset coverage', () => {
    const input = profileInput();
    // Card inset from all edges by far more than half the gap: the
    // engine emits no main-inset, and coverage must name that instead
    // of passing the card junction unmeasured.
    input.mainCard = rect('main', 400, 200, 1200, 800);
    const result = evaluateProfileGeometry('dockflow', input);
    expect(result.ok).toBe(false);
    expect(result.problems.join(' ')).toContain('main-inset');
  });

  test('arguments select profiles, screenshots and the signed-in pass', () => {
    const all = parseGeometryArgs([]);
    expect(all.profiles).toEqual([...GEOMETRY_PROFILE_IDS]);
    expect(all.signedIn).toBe(true);
    const some = parseGeometryArgs([
      'http://127.0.0.1:5199/',
      '--profile',
      'macos,zed',
      '--screenshot-dir',
      '/tmp/shots',
      '--no-signed-in',
    ]);
    expect(some.url).toBe('http://127.0.0.1:5199/');
    expect(some.profiles).toEqual(['macos', 'zed']);
    expect(some.screenshotDir).toBe('/tmp/shots');
    expect(some.signedIn).toBe(false);
    expect(() => parseGeometryArgs(['--profile', 'nope'])).toThrow('unknown profile');
  });
  test('density passes seed an explicit density on the default profile', () => {
    expect([...GEOMETRY_DENSITIES]).toEqual(['compact', 'spacious']);
    for (const density of GEOMETRY_DENSITIES) {
      const seed = JSON.parse(densitySeedSettings('dockflow', density)) as {
        values: Record<string, unknown>;
      };
      expect(seed.values['appearance.density']).toBe(density);
      expect(seed.values['appearance.profileState']).toBeDefined();
    }
  });
});

describe('seeded profile applied wait', () => {
  test('resolves once the stamp names the seeded profile as applied', async () => {
    const seen: { expected?: string; timeout?: number } = {};
    const page = {
      waitForFunction: async (
        predicate: (expected: string) => boolean,
        expected: string,
        options: { timeout: number },
      ) => {
        seen.expected = expected;
        seen.timeout = options.timeout;
        // The predicate is the real gate: it reads the stamp off
        // <html> and holds only for the seeded profile, applied.
        const stamp = { activeProfile: 'macos', profileApplied: 'true' };
        Object.defineProperty(globalThis, 'document', {
          configurable: true,
          value: { documentElement: { dataset: stamp } },
        });
        try {
          expect(predicate('macos')).toBe(true);
          stamp.profileApplied = 'false';
          expect(predicate('macos')).toBe(false);
          stamp.profileApplied = 'true';
          expect(predicate('windows')).toBe(false);
        } finally {
          Reflect.deleteProperty(globalThis, 'document');
        }
      },
      evaluate: async () => ({ activeProfile: 'macos', profileApplied: 'true' }),
    };
    await waitForSeededProfileApplied(page, 'macos', 'macos');
    expect(seen).toEqual({ expected: 'macos', timeout: 60_000 });
  });

  test('throws plainly on timeout, naming the stamp it found', async () => {
    const page = {
      waitForFunction: async () => {
        throw new Error('Timeout 60000ms exceeded');
      },
      evaluate: async () => ({ activeProfile: 'dockflow', profileApplied: 'false' }),
    };
    await expect(waitForSeededProfileApplied(page, 'claude', 'claude')).rejects.toThrow(
      'geometry-probe claude: seeded profile claude not applied within 60s (data-active-profile=dockflow, data-profile-applied=false); refusing to measure the wrong profile',
    );
  });

  test('throws plainly when the stamp cannot be read at all', async () => {
    const page = {
      waitForFunction: async () => {
        throw new Error('Timeout 5000ms exceeded');
      },
      evaluate: async () => {
        throw new Error('page closed');
      },
    };
    await expect(
      waitForSeededProfileApplied(page, 'dockflow-compact', 'dockflow', 5_000),
    ).rejects.toThrow(
      'geometry-probe dockflow-compact: seeded profile dockflow not applied within 5s (data-active-profile=unset, data-profile-applied=unset); refusing to measure the wrong profile',
    );
  });
});
