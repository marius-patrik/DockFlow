import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { decodePng } from '../../scripts/decode-png';
import { diffImage } from '../../scripts/diff-image';
import { diffPng } from '../../scripts/diff-png';
import { dominantColourRatio } from '../../scripts/dominant-colour-ratio';
import { encodePng } from '../../scripts/encode-png';
import { profileSeedSettings } from '../../scripts/profile-seed-settings';
import { switchTourSeedSettings } from '../../scripts/switch-tour-seed-settings';
import { switchTourSteps } from '../../scripts/switch-tour-steps';
import { switchTourVerdict } from '../../scripts/switch-tour-verdict';
import {
  type PngImage,
  VISUAL_LAYER_KINDS,
  VISUAL_PROFILE_IDS,
  VISUAL_SURFACES,
} from '../../scripts/visual-regression';
import { visualReport } from '../../scripts/visual-report';

function image(width: number, height: number, fill: [number, number, number, number]): PngImage {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(fill, i * 4);
  return { width, height, data };
}

describe('visual regression PNG codec', () => {
  test('round-trips RGBA pixels', () => {
    const source = image(3, 2, [10, 20, 30, 255]);
    source.data.set([200, 100, 50, 128], 4);
    const decoded = decodePng(encodePng(source));
    expect(decoded.width).toBe(3);
    expect(decoded.height).toBe(2);
    expect([...decoded.data]).toEqual([...source.data]);
  });

  test('rejects non-PNG input plainly', () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3]))).toThrow('not a PNG');
  });
});

describe('visual regression diff', () => {
  test('identical frames pass with no bounds', () => {
    const frame = image(4, 4, [0, 0, 0, 255]);
    const diff = diffPng(frame, frame);
    expect(diff.changedPixels).toBe(0);
    expect(diff.bounds).toBeNull();
    expect(visualReport(diff)).toContain('0/16 pixels changed (0.000%)');
  });

  test('exact diff counts every changed pixel, however small the delta', () => {
    const a = image(2, 1, [100, 100, 100, 255]);
    const b = image(2, 1, [105, 100, 100, 255]);
    const diff = diffPng(a, b);
    expect(diff.changedPixels).toBe(2);
    expect(diff.maxChannelDelta).toBe(5);
  });

  test('changed pixels report ratio, delta and bounds', () => {
    const a = image(4, 4, [0, 0, 0, 255]);
    const b = image(4, 4, [0, 0, 0, 255]);
    b.data.set([255, 0, 0, 255], (1 * 4 + 2) * 4);
    const diff = diffPng(a, b);
    expect(diff.changedPixels).toBe(1);
    expect(diff.changedRatio).toBeCloseTo(1 / 16);
    expect(diff.maxChannelDelta).toBe(255);
    expect(diff.bounds).toEqual({ x: 2, y: 1, width: 1, height: 1 });
    expect(visualReport(diff)).toContain('1/16 pixels changed (6.250%)');
  });

  test('size mismatch fails plainly', () => {
    expect(() => diffPng(image(2, 2, [0, 0, 0, 255]), image(3, 2, [0, 0, 0, 255]))).toThrow(
      'size mismatch',
    );
  });

  test('dominant colour ratio detects blank frames', () => {
    expect(dominantColourRatio(image(4, 4, [255, 255, 255, 255]))).toBe(1);
    const varied = image(2, 1, [0, 0, 0, 255]);
    varied.data.set([255, 255, 255, 255], 4);
    expect(dominantColourRatio(varied)).toBe(0.5);
  });

  test('diff image marks changed pixels red', () => {
    const a = image(2, 1, [0, 0, 0, 255]);
    const b = image(2, 1, [0, 0, 0, 255]);
    b.data.set([255, 255, 255, 255], 0);
    const out = diffImage(a, b);
    expect([...out.data.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
  });
});

describe('visual regression per-profile surfaces', () => {
  test('profile ids and layer kinds match the resourcepack manifests', () => {
    const packsDir = path.join(import.meta.dir, '../../../.data/resourcepacks');
    const packIds = readdirSync(packsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect([...VISUAL_PROFILE_IDS].sort() as string[]).toEqual(packIds);
    for (const id of VISUAL_PROFILE_IDS) {
      const profile = parseYaml<{ id: string; stack: string[] }>(
        readFileSync(path.join(packsDir, id, 'profiles/profile.yaml'), 'utf8'),
      );
      expect(profile.id).toBe(id);
      expect(profile.stack).toEqual([...VISUAL_LAYER_KINDS]);
    }
  });

  test('every profile has one surface with its own baseline', () => {
    const profileSurfaces = VISUAL_SURFACES.filter((surface) => surface.profileId);
    expect(profileSurfaces.map((surface) => surface.profileId).sort()).toEqual(
      [...VISUAL_PROFILE_IDS].sort(),
    );
    const baselines = VISUAL_SURFACES.map((surface) => surface.baseline);
    expect(new Set(baselines).size).toBe(baselines.length);
    for (const surface of profileSurfaces)
      expect(surface.baseline).toBe(`.dev/tests/visual/shell-${surface.profileId}.png`);
  });

  test('seed activates the profile with every layer enabled', () => {
    const seed = JSON.parse(profileSeedSettings('macos')) as {
      values: Record<string, { activeProfileId: string; stack: unknown[] }>;
    };
    const state = seed.values['appearance.profileState'];
    expect(state?.activeProfileId).toBe('macos');
    expect(state?.stack).toEqual(
      VISUAL_LAYER_KINDS.map((kind) => ({ profileId: 'macos', kind, enabled: true })),
    );
  });
});

describe('profile switch tour (TODO row 67)', () => {
  test('tour visits every profile forward then reverse, ending home', () => {
    const steps = switchTourSteps();
    expect(steps).toHaveLength(VISUAL_PROFILE_IDS.length * 2);
    expect(steps.slice(0, VISUAL_PROFILE_IDS.length).map((s) => s.profileId)).toEqual([
      ...VISUAL_PROFILE_IDS,
    ]);
    expect(steps.slice(VISUAL_PROFILE_IDS.length).map((s) => s.profileId)).toEqual(
      [...VISUAL_PROFILE_IDS].reverse(),
    );
    expect(steps.at(-1)?.profileId).toBe(VISUAL_PROFILE_IDS[0]);
    expect(new Set(steps.map((s) => s.screenshot)).size).toBe(steps.length);
  });

  test('seed gives every profile bucket its own tweak, first profile active', () => {
    const seed = JSON.parse(switchTourSeedSettings()) as {
      values: Record<string, unknown> & {
        'appearance.profileState'?: {
          activeProfileId?: string;
          settingsByProfile?: Record<string, Record<string, unknown>>;
        };
      };
    };
    const state = seed.values['appearance.profileState'];
    expect(state?.activeProfileId).toBe(VISUAL_PROFILE_IDS[0]);
    for (const [index, id] of VISUAL_PROFILE_IDS.entries())
      expect(state?.settingsByProfile?.[id]?.['editor.fontSize']).toBe(13 + index);
    expect(seed.values['editor.fontSize']).toBe(13);
  });

  test('verdict passes when each stop is active with its tweak restored', () => {
    const steps = switchTourSteps(['dockflow', 'macos']);
    const verdict = switchTourVerdict(
      steps,
      steps.map((step) => ({
        profileId: step.profileId,
        lap: step.lap,
        activeProfileId: step.profileId,
        editorFontSize: step.editorFontSize,
        dominantRatio: 0.4,
      })),
    );
    expect(verdict.ok).toBe(true);
    expect(verdict.detail).toContain('4 stops');
  });

  test('verdict names the stop whose tweak was not restored', () => {
    const steps = switchTourSteps(['dockflow', 'macos']);
    const verdict = switchTourVerdict(
      steps,
      steps.map((step) => ({
        profileId: step.profileId,
        lap: step.lap,
        activeProfileId: step.profileId,
        editorFontSize:
          step.lap === 'reverse' && step.profileId === 'dockflow' ? 14 : step.editorFontSize,
        dominantRatio: 0.4,
      })),
    );
    expect(verdict.ok).toBe(false);
    expect(verdict.detail).toContain('reverse dockflow');
  });
});
