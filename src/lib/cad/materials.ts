import type { CadAppearance, CadCanvas, CadDesign, CadPhysicalMaterial } from '../cad-types';

/**
 * Materials & appearance engine (Fusion parity §10): physical material
 * library (density/strength/modulus/thermal), appearance library
 * (PBR colour/roughness/metalness/reflectivity/texture), assignment
 * per body/component/face, mass from volume × density, decal/canvas
 * placement maths. Pure and shared by panel + server, so agents via
 * `cad.*` MCP tools resolve exactly what the viewport renders.
 * Library values are typical room-temperature handbook figures.
 */

const material = (
  id: string,
  name: string,
  category: string,
  density: number,
  yieldStrength: number,
  ultimateStrength: number,
  youngsModulus: number,
  poissonRatio: number,
  thermalConductivity: number,
  thermalExpansion: number,
  appearanceId: string,
  specificHeat?: number | undefined,
): CadPhysicalMaterial => ({
  id,
  name,
  category,
  density,
  yieldStrength,
  ultimateStrength,
  youngsModulus,
  poissonRatio,
  thermalConductivity,
  thermalExpansion,
  appearanceId,
  specificHeat,
});

export const PHYSICAL_MATERIAL_LIBRARY: [CadPhysicalMaterial, ...CadPhysicalMaterial[]] = [
  material(
    'aluminium-6061',
    'Aluminium 6061-T6',
    'Metal',
    2.7,
    276,
    310,
    68.9,
    0.33,
    167,
    23.6,
    'brushed-aluminium',
    896,
  ),
  material(
    'aluminium-7075',
    'Aluminium 7075-T6',
    'Metal',
    2.81,
    503,
    572,
    71.7,
    0.33,
    130,
    23.4,
    'brushed-aluminium',
    960,
  ),
  material(
    'steel-mild',
    'Steel, mild (A36)',
    'Metal',
    7.85,
    250,
    400,
    200,
    0.29,
    50,
    12,
    'steel-satin',
    486,
  ),
  material(
    'steel-4140',
    'Steel 4140 annealed',
    'Metal',
    7.85,
    415,
    655,
    205,
    0.29,
    42.7,
    12.3,
    'steel-satin',
    473,
  ),
  material(
    'stainless-304',
    'Stainless steel 304',
    'Metal',
    8.0,
    215,
    505,
    193,
    0.29,
    16.2,
    17.3,
    'stainless-brushed',
    500,
  ),
  material(
    'stainless-316',
    'Stainless steel 316',
    'Metal',
    8.0,
    290,
    579,
    193,
    0.29,
    16.3,
    16,
    'stainless-brushed',
    500,
  ),
  material(
    'cast-iron',
    'Cast iron, grey',
    'Metal',
    7.15,
    130,
    200,
    110,
    0.26,
    52,
    10.8,
    'cast-iron-rough',
    460,
  ),
  material(
    'copper',
    'Copper, annealed',
    'Metal',
    8.96,
    70,
    220,
    117,
    0.34,
    401,
    16.5,
    'copper-polished',
    385,
  ),
  material(
    'brass',
    'Brass C360',
    'Metal',
    8.5,
    124,
    338,
    97,
    0.31,
    115,
    20.5,
    'brass-polished',
    380,
  ),
  material(
    'bronze',
    'Bronze C510',
    'Metal',
    8.8,
    145,
    324,
    110,
    0.34,
    50,
    17.8,
    'bronze-satin',
    377,
  ),
  material(
    'titanium-ti6al4v',
    'Titanium Ti-6Al-4V',
    'Metal',
    4.43,
    880,
    950,
    113.8,
    0.34,
    6.7,
    8.6,
    'titanium-satin',
    526,
  ),
  material(
    'magnesium-az31',
    'Magnesium AZ31',
    'Metal',
    1.77,
    200,
    260,
    45,
    0.35,
    96,
    26,
    'magnesium-matte',
    1024,
  ),
  material('zinc', 'Zinc, cast', 'Metal', 6.6, 221, 283, 85, 0.25, 113, 27.4, 'zinc-matte', 390),
  material(
    'abs',
    'ABS plastic',
    'Plastic',
    1.05,
    40,
    44,
    2.3,
    0.35,
    0.17,
    90,
    'plastic-matte-black',
    1300,
  ),
  material(
    'pla',
    'PLA (3D print)',
    'Plastic',
    1.24,
    60,
    65,
    3.5,
    0.36,
    0.13,
    68,
    'plastic-gloss-white',
    1800,
  ),
  material(
    'petg',
    'PETG',
    'Plastic',
    1.27,
    50,
    53,
    2.1,
    0.38,
    0.2,
    60,
    'plastic-gloss-white',
    1200,
  ),
  material(
    'nylon-pa6',
    'Nylon PA6',
    'Plastic',
    1.14,
    70,
    80,
    2.8,
    0.39,
    0.25,
    80,
    'plastic-matte-white',
    1700,
  ),
  material(
    'polycarbonate',
    'Polycarbonate',
    'Plastic',
    1.2,
    62,
    66,
    2.4,
    0.37,
    0.2,
    65,
    'glass-tinted',
    1200,
  ),
  material(
    'acrylic',
    'Acrylic (PMMA)',
    'Plastic',
    1.18,
    70,
    76,
    3.2,
    0.37,
    0.19,
    70,
    'glass-clear',
    1470,
  ),
  material(
    'hdpe',
    'HDPE',
    'Plastic',
    0.95,
    26,
    37,
    0.8,
    0.42,
    0.42,
    130,
    'plastic-matte-white',
    1900,
  ),
  material(
    'ptfe',
    'PTFE (Teflon)',
    'Plastic',
    2.2,
    23,
    30,
    0.5,
    0.46,
    0.25,
    135,
    'plastic-matte-white',
    1000,
  ),
  material(
    'rubber',
    'Rubber, natural',
    'Elastomer',
    0.92,
    15,
    25,
    0.05,
    0.49,
    0.13,
    200,
    'rubber-black',
    2000,
  ),
  material(
    'silicone',
    'Silicone rubber',
    'Elastomer',
    1.1,
    6,
    9,
    0.02,
    0.49,
    0.2,
    270,
    'rubber-black',
    1460,
  ),
  material('oak', 'Oak wood', 'Wood', 0.72, 40, 95, 11, 0.35, 0.17, 5, 'wood-oak', 1700),
  material('pine', 'Pine wood', 'Wood', 0.5, 30, 70, 9, 0.35, 0.12, 5, 'wood-pine', 1700),
  material('plywood', 'Plywood, birch', 'Wood', 0.68, 35, 60, 8, 0.3, 0.15, 6, 'wood-pine', 1700),
  material('mdf', 'MDF board', 'Wood', 0.75, 20, 30, 3.5, 0.3, 0.14, 8, 'wood-pine', 1700),
  material(
    'carbon-fibre',
    'Carbon fibre UD laminate',
    'Composite',
    1.6,
    900,
    1200,
    135,
    0.3,
    5,
    1,
    'carbon-weave',
    1000,
  ),
  material(
    'gfrp',
    'Glass fibre laminate (GFRP)',
    'Composite',
    1.9,
    300,
    450,
    25,
    0.3,
    0.3,
    10,
    'fibreglass',
    1000,
  ),
  material(
    'glass-soda',
    'Glass, soda-lime',
    'Glass/Ceramic',
    2.5,
    40,
    70,
    70,
    0.22,
    1.0,
    9,
    'glass-clear',
    840,
  ),
  material(
    'borosilicate',
    'Borosilicate glass',
    'Glass/Ceramic',
    2.23,
    40,
    70,
    64,
    0.2,
    1.1,
    3.3,
    'glass-clear',
    830,
  ),
  material(
    'alumina',
    'Alumina ceramic',
    'Glass/Ceramic',
    3.9,
    300,
    350,
    380,
    0.22,
    30,
    8,
    'ceramic-white',
    880,
  ),
  material(
    'concrete',
    'Concrete',
    'Glass/Ceramic',
    2.4,
    30,
    40,
    30,
    0.2,
    1.4,
    10,
    'concrete-grey',
    880,
  ),
  material('cork', 'Cork', 'Wood', 0.24, 1, 2, 0.03, 0.2, 0.04, 50, 'cork', 1800),
];

const appearance = (
  id: string,
  name: string,
  category: string,
  color: string,
  roughness: number,
  metalness: number,
  reflectivity: number,
  extra: Partial<CadAppearance> = {},
): CadAppearance => ({ id, name, category, color, roughness, metalness, reflectivity, ...extra });

export const APPEARANCE_LIBRARY: CadAppearance[] = [
  appearance('paint-gloss-red', 'Paint, gloss red', 'Paint', '#b91c1c', 0.25, 0, 0.6),
  appearance('paint-gloss-blue', 'Paint, gloss blue', 'Paint', '#1d4ed8', 0.25, 0, 0.6),
  appearance('paint-matte-black', 'Paint, matte black', 'Paint', '#171717', 0.85, 0, 0.1),
  appearance('paint-satin-white', 'Paint, satin white', 'Paint', '#f5f5f4', 0.45, 0, 0.35),
  appearance(
    'paint-metallic-silver',
    'Paint, metallic silver',
    'Paint',
    '#c0c4cc',
    0.35,
    0.85,
    0.7,
  ),
  appearance('brushed-aluminium', 'Aluminium, brushed', 'Metal finish', '#c8ccd2', 0.38, 1, 0.8),
  appearance(
    'anodised-black',
    'Aluminium, black anodised',
    'Metal finish',
    '#26282c',
    0.5,
    0.9,
    0.4,
  ),
  appearance('anodised-blue', 'Aluminium, blue anodised', 'Metal finish', '#2563eb', 0.4, 0.9, 0.6),
  appearance('chrome-polished', 'Chrome, polished', 'Metal finish', '#e8eaed', 0.05, 1, 1),
  appearance('steel-satin', 'Steel, satin', 'Metal finish', '#9aa0a8', 0.45, 1, 0.7),
  appearance('stainless-brushed', 'Stainless, brushed', 'Metal finish', '#b8bcc2', 0.32, 1, 0.8),
  appearance('cast-iron-rough', 'Cast iron, rough', 'Metal finish', '#3f4247', 0.9, 0.6, 0.15),
  appearance('copper-polished', 'Copper, polished', 'Metal finish', '#b87333', 0.2, 1, 0.9),
  appearance('brass-polished', 'Brass, polished', 'Metal finish', '#c9a227', 0.22, 1, 0.9),
  appearance('bronze-satin', 'Bronze, satin', 'Metal finish', '#8c6a3f', 0.45, 1, 0.6),
  appearance('titanium-satin', 'Titanium, satin', 'Metal finish', '#a8a29e', 0.42, 1, 0.65),
  appearance('magnesium-matte', 'Magnesium, matte', 'Metal finish', '#b0aca4', 0.7, 0.8, 0.3),
  appearance('zinc-matte', 'Zinc, matte', 'Metal finish', '#a3a8ad', 0.65, 0.9, 0.35),
  appearance('plastic-matte-black', 'Plastic, matte black', 'Plastic', '#1c1c1e', 0.8, 0, 0.12),
  appearance('plastic-matte-white', 'Plastic, matte white', 'Plastic', '#ececec', 0.75, 0, 0.15),
  appearance('plastic-gloss-white', 'Plastic, gloss white', 'Plastic', '#fafafa', 0.3, 0, 0.5),
  appearance('plastic-gloss-orange', 'Plastic, gloss orange', 'Plastic', '#ea580c', 0.3, 0, 0.5),
  appearance('rubber-black', 'Rubber, black', 'Elastomer', '#111113', 0.95, 0, 0.05),
  appearance('wood-oak', 'Wood, oak', 'Wood', '#a67c52', 0.7, 0, 0.1, {
    texture: { image: 'procedural:oak-grain', scale: 1, rotation: 0, bumpScale: 0.2 },
  }),
  appearance('wood-pine', 'Wood, pine', 'Wood', '#d9b380', 0.75, 0, 0.08, {
    texture: { image: 'procedural:pine-grain', scale: 1, rotation: 0, bumpScale: 0.15 },
  }),
  appearance('cork', 'Cork', 'Wood', '#c8a165', 0.95, 0, 0.03),
  appearance('fabric-grey', 'Fabric, grey weave', 'Fabric', '#6b7280', 0.95, 0, 0.03, {
    texture: { image: 'procedural:fabric-weave', scale: 4, rotation: 0, bumpScale: 0.4 },
  }),
  appearance('carbon-weave', 'Carbon fibre weave', 'Composite', '#1a1a1c', 0.35, 0.2, 0.6, {
    texture: { image: 'procedural:carbon-weave', scale: 6, rotation: 45, bumpScale: 0.3 },
  }),
  appearance('fibreglass', 'Fibreglass, natural', 'Composite', '#d6cfb8', 0.6, 0, 0.2),
  appearance('glass-clear', 'Glass, clear', 'Glass', '#dfe9ec', 0.05, 0, 0.9, { opacity: 0.25 }),
  appearance('glass-tinted', 'Glass, tinted', 'Glass', '#5b7a85', 0.08, 0, 0.85, { opacity: 0.45 }),
  appearance('ceramic-white', 'Ceramic, white glaze', 'Glass/Ceramic', '#f8f7f2', 0.18, 0, 0.7),
  appearance('concrete-grey', 'Concrete, grey', 'Glass/Ceramic', '#9c9a94', 0.95, 0, 0.03),
];

/** Default when nothing is assigned (viewport stock look). */
export const DEFAULT_APPEARANCE: CadAppearance = appearance(
  'default',
  'Default',
  'Paint',
  '#7dd3fc',
  0.45,
  0.1,
  0.4,
);

export function allMaterials(design: CadDesign): CadPhysicalMaterial[] {
  return [...PHYSICAL_MATERIAL_LIBRARY, ...(design.customMaterials ?? [])];
}

export function allAppearances(design: CadDesign): CadAppearance[] {
  return [...APPEARANCE_LIBRARY, ...(design.customAppearances ?? [])];
}

export function findMaterial(
  design: CadDesign,
  materialId: string | undefined,
): CadPhysicalMaterial | null {
  if (!materialId) return null;
  return allMaterials(design).find((entry) => entry.id === materialId) ?? null;
}

export function findAppearance(
  design: CadDesign,
  appearanceId: string | undefined,
): CadAppearance | null {
  if (!appearanceId) return null;
  return allAppearances(design).find((entry) => entry.id === appearanceId) ?? null;
}

/** Body material: configuration override already applied upstream. */
export function bodyMaterial(design: CadDesign): CadPhysicalMaterial | null {
  return findMaterial(design, design.bodyMaterialId);
}

/** Per-component material override, falling back to the body material. */
export function componentMaterial(
  design: CadDesign,
  instanceId: string | undefined,
): CadPhysicalMaterial | null {
  const overrideId = instanceId ? design.componentMaterialIds?.[instanceId] : undefined;
  return findMaterial(design, overrideId) ?? bodyMaterial(design);
}

/**
 * Effective appearance: face override wins, then the synced material
 * appearance when follow-material is on, then the body appearance.
 * Removing a face override therefore returns to the body appearance.
 */
export function resolveAppearance(design: CadDesign, faceIndex?: number): CadAppearance {
  if (faceIndex !== undefined) {
    const override = findAppearance(design, design.faceAppearanceIds?.[String(faceIndex)]);
    if (override) return override;
  }
  if (design.appearanceFollowsMaterial) {
    const synced = findAppearance(design, bodyMaterial(design)?.appearanceId);
    if (synced) return synced;
  }
  return findAppearance(design, design.bodyAppearanceId) ?? DEFAULT_APPEARANCE;
}

/** Mass in grams: volume mm³ → cm³ × density g/cm³. */
export function massGrams(volumeMm3: number, material: CadPhysicalMaterial | null): number | null {
  if (!material || !Number.isFinite(volumeMm3)) return null;
  return (Math.abs(volumeMm3) / 1000) * material.density;
}

export interface CadMassEntry {
  id: string;
  volumeMm3: number;
  centroid?: [number, number, number] | undefined;
  materialId?: string | undefined;
}

/** Per-entry + total mass with mass-weighted centroid (assembly §8). */
export function massAnalysis(design: CadDesign, entries: CadMassEntry[]) {
  const rows = entries.map((entry) => {
    const material = entry.materialId
      ? findMaterial(design, entry.materialId)
      : bodyMaterial(design);
    return {
      id: entry.id,
      volumeMm3: entry.volumeMm3,
      materialId: material?.id ?? null,
      materialName: material?.name ?? null,
      massGrams: massGrams(entry.volumeMm3, material),
      centroid: entry.centroid ?? null,
    };
  });
  const totalMassGrams = rows.reduce((sum, row) => sum + (row.massGrams ?? 0), 0);
  let weightedCentroid: [number, number, number] | null = null;
  if (totalMassGrams > 0 && rows.every((row) => row.centroid && row.massGrams !== null)) {
    weightedCentroid = [0, 1, 2].map(
      (axis) =>
        rows.reduce((sum, row) => sum + (row.massGrams ?? 0) * (row.centroid?.[axis] ?? 0), 0) /
        totalMassGrams,
    ) as [number, number, number];
  }
  return { rows, totalMassGrams, weightedCentroid };
}

const clamp01 = (value: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;

/** Validate/clamp an edited appearance (editor + agent input). */
export function normalizeAppearance(input: CadAppearance): CadAppearance {
  return {
    ...input,
    color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color.toLowerCase() : '#888888',
    roughness: clamp01(input.roughness, 0.5),
    metalness: clamp01(input.metalness, 0),
    reflectivity: clamp01(input.reflectivity, 0.4),
    opacity: input.opacity === undefined ? undefined : clamp01(input.opacity, 1),
    texture: input.texture
      ? {
          ...input.texture,
          scale: Math.min(100, Math.max(0.01, input.texture.scale || 1)),
          rotation: ((input.texture.rotation % 360) + 360) % 360,
          bumpScale:
            input.texture.bumpScale === undefined
              ? undefined
              : Math.min(2, Math.max(0, input.texture.bumpScale)),
        }
      : undefined,
  };
}

export function normalizeMaterial(input: CadPhysicalMaterial): CadPhysicalMaterial {
  const positive = (value: number, fallback: number) =>
    Number.isFinite(value) && value > 0 ? value : fallback;
  return {
    ...input,
    density: positive(input.density, 1),
    yieldStrength: Math.max(0, input.yieldStrength || 0),
    ultimateStrength: Math.max(0, input.ultimateStrength || 0),
    youngsModulus: positive(input.youngsModulus, 1),
    poissonRatio: Math.min(0.5, Math.max(0, input.poissonRatio || 0)),
    thermalConductivity: Math.max(0, input.thermalConductivity || 0),
    thermalExpansion: input.thermalExpansion || 0,
  };
}

/** Copy a library material into the design as an editable custom. */
export function copyMaterialToCustom(
  design: CadDesign,
  materialId: string,
  newId: string,
  name?: string | undefined,
): CadDesign {
  const source = findMaterial(design, materialId);
  if (!source) throw new Error(`unknown CAD material ${materialId}`);
  const copy: CadPhysicalMaterial = {
    ...source,
    id: newId,
    name: name?.trim() || `${source.name} (custom)`,
    custom: true,
  };
  return {
    ...design,
    customMaterials: [...(design.customMaterials ?? []), copy],
    bodyMaterialId: newId,
  };
}

export function copyAppearanceToCustom(
  design: CadDesign,
  appearanceId: string,
  newId: string,
  name?: string | undefined,
): CadDesign {
  const source = findAppearance(design, appearanceId) ?? DEFAULT_APPEARANCE;
  const copy: CadAppearance = {
    ...source,
    id: newId,
    name: name?.trim() || `${source.name} (custom)`,
    custom: true,
    texture: source.texture ? { ...source.texture } : undefined,
  };
  return {
    ...design,
    customAppearances: [...(design.customAppearances ?? []), copy],
    bodyAppearanceId: newId,
    appearanceFollowsMaterial: false,
  };
}

/**
 * Two-point canvas calibration: the marked image span (fractions of
 * the canvas width) is a known distance, so the full width scales to
 * distance / span. Returns the recalibrated canvas.
 */
export function calibrateCanvas(
  canvas: CadCanvas,
  from: number,
  to: number,
  distanceMm: number,
): CadCanvas {
  const span = Math.abs(to - from);
  if (!(span > 0) || !(distanceMm > 0)) {
    throw new Error('canvas calibration needs two distinct points and a positive distance');
  }
  return {
    ...canvas,
    width: distanceMm / span,
    calibration: { from, to, distanceMm },
  };
}

/** Texture UV transform (repeat/rotation) for the viewport material. */
export function textureTransform(appearance: CadAppearance): {
  repeat: number;
  rotationRad: number;
  bumpScale: number;
} {
  return {
    repeat: appearance.texture?.scale ?? 1,
    rotationRad: ((appearance.texture?.rotation ?? 0) * Math.PI) / 180,
    bumpScale: appearance.texture?.bumpScale ?? 0,
  };
}
