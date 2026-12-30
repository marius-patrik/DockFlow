import { describe, expect, test } from 'bun:test';
import { calibrateCanvas } from '../../../packages/client/src/lib/cad/calibrate-canvas';
import { copyAppearanceToCustom } from '../../../packages/client/src/lib/cad/copy-appearance-to-custom';
import { copyMaterialToCustom } from '../../../packages/client/src/lib/cad/copy-material-to-custom';
import { findMaterial } from '../../../packages/client/src/lib/cad/find-material';
import { massAnalysis } from '../../../packages/client/src/lib/cad/mass-analysis';
import { massGrams } from '../../../packages/client/src/lib/cad/mass-grams';
import {
  APPEARANCE_LIBRARY,
  PHYSICAL_MATERIAL_LIBRARY,
} from '../../../packages/client/src/lib/cad/materials';
import { normalizeAppearance } from '../../../packages/client/src/lib/cad/normalize-appearance';
import { resolveAppearance } from '../../../packages/client/src/lib/cad/resolve-appearance';
import { textureTransform } from '../../../packages/client/src/lib/cad/texture-transform';
import { type CadDesign, defaultCadDesign } from '../../../packages/client/src/lib/cad-types';

describe('cad materials library (§10)', () => {
  test('library covers metals/plastics/wood/composites/glass with full properties', () => {
    const categories = new Set(PHYSICAL_MATERIAL_LIBRARY.map((m) => m.category));
    for (const category of ['Metal', 'Plastic', 'Wood', 'Composite', 'Glass/Ceramic']) {
      expect(categories.has(category)).toBe(true);
    }
    for (const entry of PHYSICAL_MATERIAL_LIBRARY) {
      expect(entry.density).toBeGreaterThan(0);
      expect(entry.youngsModulus).toBeGreaterThan(0);
      expect(entry.poissonRatio).toBeGreaterThan(0);
      expect(entry.poissonRatio).toBeLessThanOrEqual(0.5);
      expect(entry.thermalConductivity).toBeGreaterThan(0);
      expect(entry.ultimateStrength).toBeGreaterThanOrEqual(entry.yieldStrength);
      // Every synced appearance exists in the appearance library.
      expect(APPEARANCE_LIBRARY.some((a) => a.id === entry.appearanceId)).toBe(true);
    }
    const ids = new Set(PHYSICAL_MATERIAL_LIBRARY.map((m) => m.id));
    expect(ids.size).toBe(PHYSICAL_MATERIAL_LIBRARY.length);
  });

  test('mass from volume × density; aluminium block analytic', () => {
    const design = defaultCadDesign();
    const aluminium = findMaterial(design, 'aluminium-6061');
    // 50×30×10 mm = 15000 mm³ = 15 cm³ × 2.7 g/cm³ = 40.5 g.
    expect(massGrams(15000, aluminium)).toBeCloseTo(40.5, 9);
    expect(massGrams(15000, null)).toBeNull();
    const steel = findMaterial(design, 'steel-mild');
    expect(massGrams(15000, steel)).toBeCloseTo(117.75, 9);
  });

  test('mass analysis weights the centroid by per-entry material', () => {
    const design: CadDesign = { ...defaultCadDesign(), bodyMaterialId: 'aluminium-6061' };
    const result = massAnalysis(design, [
      { id: 'a', volumeMm3: 1000, centroid: [0, 0, 0] },
      { id: 'b', volumeMm3: 1000, centroid: [10, 0, 0], materialId: 'steel-mild' },
    ]);
    // 2.7 g + 7.85 g; centroid x = 7.85×10 / 10.55.
    expect(result.totalMassGrams).toBeCloseTo(10.55, 9);
    expect(result.weightedCentroid?.[0]).toBeCloseTo(78.5 / 10.55, 9);
  });

  test('custom copy is editable and assigned; unknown material throws', () => {
    const design = copyMaterialToCustom(defaultCadDesign(), 'abs', 'my-abs', 'My ABS');
    expect(design.bodyMaterialId).toBe('my-abs');
    expect(findMaterial(design, 'my-abs')?.name).toBe('My ABS');
    expect(findMaterial(design, 'my-abs')?.custom).toBe(true);
    expect(() => copyMaterialToCustom(design, 'nope', 'x')).toThrow(/unknown CAD material/);
  });
});

describe('cad appearance resolution (§10)', () => {
  test('face override wins, removal returns to body, follow-material syncs', () => {
    const design: CadDesign = {
      ...defaultCadDesign(),
      bodyMaterialId: 'copper',
      bodyAppearanceId: 'paint-gloss-red',
      faceAppearanceIds: { '3': 'chrome-polished' },
    };
    expect(resolveAppearance(design).id).toBe('paint-gloss-red');
    expect(resolveAppearance(design, 3).id).toBe('chrome-polished');
    expect(resolveAppearance(design, 4).id).toBe('paint-gloss-red');
    const cleared: CadDesign = { ...design, faceAppearanceIds: {} };
    expect(resolveAppearance(cleared, 3).id).toBe('paint-gloss-red');
    const following: CadDesign = { ...design, appearanceFollowsMaterial: true };
    expect(resolveAppearance(following).id).toBe('copper-polished');
    // Face override still wins over the synced appearance.
    expect(resolveAppearance(following, 3).id).toBe('chrome-polished');
  });

  test('appearance editor values clamp; texture transform converts', () => {
    const normalized = normalizeAppearance({
      id: 'x',
      name: 'X',
      category: 'Paint',
      color: 'red',
      roughness: 2,
      metalness: -1,
      reflectivity: Number.NaN,
      texture: { image: 'a.png', scale: 0, rotation: 450, bumpScale: 9 },
    });
    expect(normalized.color).toBe('#888888');
    expect(normalized.roughness).toBe(1);
    expect(normalized.metalness).toBe(0);
    expect(normalized.texture?.rotation).toBe(90);
    expect(normalized.texture?.bumpScale).toBe(2);
    const transform = textureTransform(normalized);
    expect(transform.rotationRad).toBeCloseTo(Math.PI / 2, 9);
  });

  test('custom appearance copy turns follow-material off', () => {
    const design = copyAppearanceToCustom(
      { ...defaultCadDesign(), appearanceFollowsMaterial: true },
      'wood-oak',
      'my-oak',
    );
    expect(design.bodyAppearanceId).toBe('my-oak');
    expect(design.appearanceFollowsMaterial).toBe(false);
    expect(resolveAppearance(design).texture?.image).toBe('procedural:oak-grain');
  });

  test('canvas two-point calibration scales width', () => {
    const canvas = calibrateCanvas(
      {
        id: 'c1',
        name: 'Ref',
        image: 'ref.png',
        plane: 'XY',
        origin: [0, 0, 0],
        width: 100,
        opacity: 0.5,
      },
      0.2,
      0.7,
      50,
    );
    // Marked span is half the width and measures 50 mm → width 100 mm.
    expect(canvas.width).toBeCloseTo(100, 9);
    expect(canvas.calibration?.distanceMm).toBe(50);
    expect(() => calibrateCanvas(canvas, 0.5, 0.5, 10)).toThrow(/calibration/);
  });
});
