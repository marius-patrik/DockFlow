import { describe, expect, test } from 'bun:test';
import { STACKUP_PRESETS } from '../../../packages/client/src/lib/kicad/board-setup';
import { trackImpedanceReadout } from '../../../packages/client/src/lib/kicad/track-impedance-readout';
import { trackSegmentsImpedanceReadout } from '../../../packages/client/src/lib/kicad/track-segments-impedance-readout';

const preset = (id: string) => {
  const found = STACKUP_PRESETS.find((entry) => entry.id === id);
  if (!found) throw new Error(`missing preset ${id}`);
  return found.stackup;
};

describe('kicad track impedance readout', () => {
  test('outer layer on 4-layer preset is microstrip near 50 ohm at 0.35mm', () => {
    const readout = trackImpedanceReadout({
      stackup: preset('4l-1.6'),
      layer: 'F.Cu',
      widthMm: 0.35,
    });
    expect(readout.model).toBe('microstrip');
    expect(readout.referenceLayers).toEqual(['In1.Cu']);
    expect(readout.dielectricMm).toBeCloseTo(0.21);
    expect(readout.epsilonR).toBeCloseTo(4.2);
    expect(readout.impedanceOhm).toBeGreaterThan(48);
    expect(readout.impedanceOhm).toBeLessThan(54);
    expect(readout.propagationDelayPsPerMm).toBeGreaterThan(5);
    expect(readout.propagationDelayPsPerMm).toBeLessThan(7);
  });

  test('narrower outer track reads higher impedance', () => {
    const stackup = preset('4l-1.6');
    const narrow = trackImpedanceReadout({ stackup, layer: 'F.Cu', widthMm: 0.2 });
    const wide = trackImpedanceReadout({ stackup, layer: 'F.Cu', widthMm: 0.35 });
    expect(narrow.impedanceOhm).toBeGreaterThan(wide.impedanceOhm);
  });

  test('inner layer between two references is stripline with both planes named', () => {
    const readout = trackImpedanceReadout({
      stackup: preset('4l-1.6'),
      layer: 'In1.Cu',
      widthMm: 0.2,
    });
    expect(readout.model).toBe('stripline');
    expect(readout.referenceLayers).toEqual(['F.Cu', 'In2.Cu']);
    expect(readout.dielectricMm).toBeCloseTo(0.21 + 0.035 + 1.02);
    expect(readout.impedanceOhm).toBeGreaterThan(65);
    expect(readout.impedanceOhm).toBeLessThan(78);
    expect(readout.assumptions.join(' ')).toContain('Asymmetric');
  });

  test('coplanar gap switches outer readout to grounded coplanar waveguide', () => {
    const readout = trackImpedanceReadout({
      stackup: preset('4l-1.6'),
      layer: 'F.Cu',
      widthMm: 0.35,
      coplanarGapMm: 0.2,
    });
    expect(readout.model).toBe('coplanar-waveguide');
    expect(readout.impedanceOhm).toBeGreaterThan(0);
    expect(readout.effectiveDielectric).not.toBeNull();
  });

  test('unknown layer and missing epsilon refuse by name', () => {
    expect(() =>
      trackImpedanceReadout({ stackup: preset('2l-1.6'), layer: 'In1.Cu', widthMm: 0.3 }),
    ).toThrow('In1.Cu is not a copper entry');
    const stackup = structuredClone(preset('2l-1.6'));
    for (const entry of stackup.entries)
      if (entry.kind === 'dielectric') entry.epsilonR = undefined;
    expect(() => trackImpedanceReadout({ stackup, layer: 'F.Cu', widthMm: 0.3 })).toThrow(
      'no epsilon_r',
    );
    expect(() =>
      trackImpedanceReadout({ stackup: preset('2l-1.6'), layer: 'F.Cu', widthMm: 0 }),
    ).toThrow('widthMm must be > 0');
  });

  test('segment readout weights impedance by length and sums delay', () => {
    const readout = trackSegmentsImpedanceReadout({
      stackup: preset('4l-1.6'),
      segments: [
        { layer: 'F.Cu', widthMm: 0.35, lengthMm: 30 },
        { layer: 'In1.Cu', widthMm: 0.2, lengthMm: 10 },
      ],
    });
    expect(readout.totalLengthMm).toBe(40);
    expect(readout.segments).toHaveLength(2);
    expect(readout.minImpedanceOhm).toBeLessThan(readout.lengthWeightedImpedanceOhm);
    expect(readout.lengthWeightedImpedanceOhm).toBeLessThan(readout.maxImpedanceOhm);
    expect(readout.totalDelayPs).toBeCloseTo(
      readout.segments.reduce((sum, segment) => sum + segment.delayPs, 0),
    );
    expect(() =>
      trackSegmentsImpedanceReadout({ stackup: preset('4l-1.6'), segments: [] }),
    ).toThrow('segments must not be empty');
  });
});
