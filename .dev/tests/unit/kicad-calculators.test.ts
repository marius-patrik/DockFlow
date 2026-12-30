import { describe, expect, test } from 'bun:test';
import { attenuator } from '../../../packages/client/src/lib/kicad/attenuator';
import { coax } from '../../../packages/client/src/lib/kicad/coax';
import { eSeriesFinder } from '../../../packages/client/src/lib/kicad/e-series-finder';
import { electricalSpacing } from '../../../packages/client/src/lib/kicad/electrical-spacing';
import { microstrip } from '../../../packages/client/src/lib/kicad/microstrip';
import { reflection } from '../../../packages/client/src/lib/kicad/reflection';
import { regulatorDivider } from '../../../packages/client/src/lib/kicad/regulator-divider';
import { resistorColourDecode } from '../../../packages/client/src/lib/kicad/resistor-colour-decode';
import { resistorColourEncode } from '../../../packages/client/src/lib/kicad/resistor-colour-encode';
import { rfConversions } from '../../../packages/client/src/lib/kicad/rf-conversions';
import { trackCurrentCapacity } from '../../../packages/client/src/lib/kicad/track-current-capacity';
import { trackWidth } from '../../../packages/client/src/lib/kicad/track-width';
import { viaProperties } from '../../../packages/client/src/lib/kicad/via-properties';

describe('kicad calculators', () => {
  test('track width IPC-2221 known point: 1A, 10C, 1oz external ≈ 0.3mm', () => {
    const result = trackWidth({
      currentA: 1,
      temperatureRiseC: 10,
      copperThicknessUm: 35,
      layer: 'external',
      lengthMm: 100,
    });
    expect(result.widthMm).toBeGreaterThan(0.25);
    expect(result.widthMm).toBeLessThan(0.35);
    expect(result.voltageDropV).toBeGreaterThan(0);
    const back = trackCurrentCapacity({
      widthMm: result.widthMm,
      copperThicknessUm: 35,
      temperatureRiseC: 10,
      layer: 'external',
    });
    expect(back.currentA).toBeCloseTo(1, 6);
  });

  test('internal layer needs wider track than external', () => {
    const base = { currentA: 2, temperatureRiseC: 20, copperThicknessUm: 35 };
    expect(trackWidth({ ...base, layer: 'internal' }).widthMm).toBeGreaterThan(
      trackWidth({ ...base, layer: 'external' }).widthMm,
    );
  });

  test('via resistance and capacity positive', () => {
    const via = viaProperties({ drillMm: 0.3, platingThicknessUm: 25, boardThicknessMm: 1.6 });
    expect(via.resistanceOhm).toBeGreaterThan(0);
    expect(via.currentCapacityA).toBeGreaterThan(0.5);
    expect(via.inductanceNh).toBeGreaterThan(0);
  });

  test('electrical spacing table + linear above 500V', () => {
    expect(electricalSpacing({ voltageV: 24, location: 'externalUncoated' }).spacingMm).toBe(0.1);
    expect(electricalSpacing({ voltageV: 230, location: 'externalCoated' }).spacingMm).toBe(0.4);
    expect(electricalSpacing({ voltageV: 1000, location: 'internal' }).spacingMm).toBeCloseTo(
      0.25 + 0.00305 * 500,
    );
  });

  test('microstrip 50 ohm FR4 geometry in range', () => {
    const result = microstrip({ widthMm: 0.45, heightMm: 0.2, dielectricConstant: 4.4 });
    expect(result.impedanceOhm).toBeGreaterThan(40);
    expect(result.impedanceOhm).toBeLessThan(60);
  });

  test('coax RG58-like ≈ 50 ohm', () => {
    const result = coax({ innerDiameterMm: 0.9, outerDiameterMm: 2.95, dielectricConstant: 2.25 });
    expect(result.impedanceOhm).toBeGreaterThan(45);
    expect(result.impedanceOhm).toBeLessThan(55);
  });

  test('attenuator pi 6dB 50 ohm known values', () => {
    const result = attenuator({ topology: 'pi', attenuationDb: 6, impedanceOhm: 50 });
    expect(result.shuntOhm).toBeCloseTo(150.5, 0);
    expect(result.seriesOhm).toBeCloseTo(37.35, 1);
  });

  test('reflection round trip', () => {
    const result = reflection({ vswr: 2 });
    expect(result.gamma).toBeCloseTo(1 / 3, 6);
    expect(reflection({ returnLossDb: result.returnLossDb }).vswr).toBeCloseTo(2, 6);
  });

  test('LM317 divider: 5V out, R1 240 ≈ R2 720', () => {
    const result = regulatorDivider({ referenceV: 1.25, targetOutputV: 5, r1Ohm: 240 });
    expect(result.r2Ohm).toBeGreaterThan(690);
    expect(result.r2Ohm).toBeLessThan(730);
  });

  test('E24 finder hits 10k exactly, combo improves odd target', () => {
    expect(eSeriesFinder({ targetOhm: 10000 }).errorPercent).toBeCloseTo(0, 6);
    expect(Math.abs(eSeriesFinder({ targetOhm: 12345 }).errorPercent)).toBeLessThan(1);
  });

  test('colour code decode/encode round trip', () => {
    const decoded = resistorColourDecode(['yellow', 'violet', 'red', 'gold']);
    expect(decoded.resistanceOhm).toBe(4700);
    expect(decoded.tolerancePercent).toBe(5);
    const encoded = resistorColourEncode({ resistanceOhm: 4700, tolerancePercent: 5 });
    expect(encoded.bands).toEqual(['yellow', 'violet', 'red', 'gold']);
  });

  test('RF: 100MHz wavelength 3m, 30dBm = 1W', () => {
    const result = rfConversions({ frequencyMhz: 100, powerDbm: 30 });
    expect(result.wavelengthMm).toBeCloseTo(2997.9, 0);
    expect(result.powerW).toBeCloseTo(1, 6);
    expect(result.skinDepthUm).toBeGreaterThan(5);
    expect(result.skinDepthUm).toBeLessThan(8);
  });

  test('invalid inputs throw', () => {
    expect(() =>
      trackWidth({ currentA: 0, temperatureRiseC: 10, copperThicknessUm: 35, layer: 'external' }),
    ).toThrow(RangeError);
  });
});
