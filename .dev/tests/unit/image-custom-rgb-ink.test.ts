import { describe, expect, test } from 'bun:test';
import {
  buildAuthoredIccProfile,
  buildCmykIccProfile,
  buildCustomRgbIccProfile,
  convertChannelsFromProfile,
  convertRgbToProfileChannels,
  parseIccProfile,
  planProfileOnOpen,
  recognisedIccProfile,
  recognisedIccSpaceId,
} from '@dockflow/plugin-image/functions/image-colour';
import { verifyColour } from '../../../packages/server/src/image-colour';

describe('custom RGB + custom ink setup (PLAN 27)', () => {
  test('custom RGB primaries/white/gamma author and convert by own tags', () => {
    const p3ish = buildCustomRgbIccProfile({
      primaries: [
        [0.68, 0.32],
        [0.265, 0.69],
        [0.15, 0.06],
      ],
      white: [0.3457, 0.3585],
      gamma: 1.8,
    });
    const parsed = parseIccProfile(p3ish);
    expect(parsed?.name).toBe('Dockflow Custom RGB');
    expect(parsed?.colourSpace).toBe('RGB');
    expect(parsed?.gamma).toBeCloseTo(1.8, 2);
    expect(parsed?.primaries.rXYZ).toBeDefined();
    expect(recognisedIccProfile(p3ish)).toEqual({
      kind: 'rgb',
      id: 'dockflow-custom-rgb',
      name: 'Dockflow Custom RGB',
    });
    // Not a document working space.
    expect(recognisedIccSpaceId(p3ish)).toBeNull();
    // Wider primaries + D50 white + gamma 1.8 convert differently
    // from the default (sRGB geometry) custom build: own tags rule.
    const plain = buildCustomRgbIccProfile();
    const a = convertChannelsFromProfile(p3ish, [200, 40, 90], 'srgb');
    const b = convertChannelsFromProfile(plain, [200, 40, 90], 'srgb');
    expect(a.some((v, i) => Math.abs(v - (b[i] ?? 0)) > 4)).toBe(true);
    const back = convertRgbToProfileChannels(p3ish, a, 'srgb');
    back.forEach((v, i) => {
      expect(Math.abs(v - [200, 40, 90][i]!)).toBeLessThanOrEqual(3);
    });
    // White stays white through the adapted matrix.
    expect(convertChannelsFromProfile(p3ish, [255, 255, 255], 'srgb')).toEqual([255, 255, 255]);
    expect(buildAuthoredIccProfile('dockflow-custom-rgb', { gamma: 1 }).length).toBeGreaterThan(0);
  });

  test('degenerate custom RGB geometry refuses by name', () => {
    expect(() =>
      buildCustomRgbIccProfile({
        primaries: [
          [0.9, 0.9],
          [0.3, 0.6],
          [0.15, 0.06],
        ],
      }),
    ).toThrow(/Custom RGB profile refused/);
    expect(() => buildCustomRgbIccProfile({ white: [0.5, 0.6] })).toThrow(
      /Custom RGB profile refused/,
    );
  });

  test('custom RGB convert-on-open routes through its own tags', () => {
    const bytes = buildCustomRgbIccProfile({ gamma: 1.8 });
    const plan = planProfileOnOpen({
      embeddedName: 'Dockflow Custom RGB',
      recognisedSpaceId: recognisedIccSpaceId(bytes),
      recognisedProfile: recognisedIccProfile(bytes),
      workingSpaceId: 'srgb',
      action: 'convert',
    });
    expect(plan.convertFromProfileId).toBe('dockflow-custom-rgb');
    expect(plan.convertFromSpaceId).toBeNull();
    expect(plan.documentSpaceId).toBe('srgb');
  });

  test('ink colours and spot ink/dot gain bake into the A2B LUT', () => {
    const plain = buildCmykIccProfile('dockflow-cmyk-custom');
    const inky = buildCmykIccProfile('dockflow-cmyk-custom', {
      inkColours: { cyan: [0, 160, 200], magenta: [200, 0, 120] },
      spotInkColour: [40, 30, 90],
      spotDotGain: 0.35,
    });
    expect(recognisedIccProfile(inky)?.id).toBe('dockflow-cmyk-custom');
    const a = convertChannelsFromProfile(plain, [80, 20, 10, 60], 'srgb');
    const b = convertChannelsFromProfile(inky, [80, 20, 10, 60], 'srgb');
    expect(b.some((v, i) => Math.abs(v - (a[i] ?? 0)) > 4)).toBe(true);
    // Spot dot gain alone moves the K plate rendering.
    const spotGain = buildCmykIccProfile('dockflow-cmyk-custom', { spotDotGain: 0.4 });
    const c = convertChannelsFromProfile(spotGain, [0, 0, 0, 128], 'srgb');
    const d = convertChannelsFromProfile(plain, [0, 0, 0, 128], 'srgb');
    expect(c[0]!).toBeLessThan(d[0]! - 4);
    // Newsprint is its own authored build.
    expect(recognisedIccProfile(buildCmykIccProfile('dockflow-cmyk-newsprint'))?.id).toBe(
      'dockflow-cmyk-newsprint',
    );
  });

  test('UCR, black generation and UCA shape the B2A separation', () => {
    const gcr = buildCmykIccProfile('dockflow-cmyk-custom');
    const ucr = buildCmykIccProfile('dockflow-cmyk-custom', {
      separation: 'ucr',
      ucr: 0.9,
    });
    // Saturated colour: UCR removes far less under-colour than GCR.
    const saturatedGcr = convertRgbToProfileChannels(gcr, [200, 60, 40], 'srgb');
    const saturatedUcr = convertRgbToProfileChannels(ucr, [200, 60, 40], 'srgb');
    expect(saturatedUcr[3]!).toBeLessThan(saturatedGcr[3]!);
    // Neutral: UCR still generates black.
    const neutralUcr = convertRgbToProfileChannels(ucr, [90, 90, 90], 'srgb');
    expect(neutralUcr[3]!).toBeGreaterThan(80);
    // Heavy black generation puts more K into a mid neutral than light.
    const heavy = buildCmykIccProfile('dockflow-cmyk-custom', { blackGeneration: 1 });
    const light = buildCmykIccProfile('dockflow-cmyk-custom', { blackGeneration: 0 });
    expect(convertRgbToProfileChannels(heavy, [128, 128, 128], 'srgb')[3]!).toBeGreaterThan(
      convertRgbToProfileChannels(light, [128, 128, 128], 'srgb')[3]!,
    );
    // UCA adds CMY back under black in shadow neutrals.
    const uca = buildCmykIccProfile('dockflow-cmyk-custom', { uca: 0.6 });
    const withUca = convertRgbToProfileChannels(uca, [40, 40, 40], 'srgb');
    const withoutUca = convertRgbToProfileChannels(gcr, [40, 40, 40], 'srgb');
    expect(withUca[0]!).toBeGreaterThan(withoutUca[0]! + 4);
  });

  test('verify probes cover custom RGB and custom ink', () => {
    const verified = verifyColour();
    expect(verified.passed).toBe(verified.total);
    expect(verified.results.map((r) => r.id)).toContain('custom-rgb');
    expect(verified.results.map((r) => r.id)).toContain('custom-ink');
  });
});
