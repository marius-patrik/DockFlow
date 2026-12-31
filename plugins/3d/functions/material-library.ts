import { hexToLinear } from './hex-to-linear';
import type { MaterialLibraryEntry } from './materials';

/** Built-in material library (asset-browser starters). Values are
 * physical starting points, not baked looks. */
export function materialLibrary(): MaterialLibraryEntry[] {
  return [
    { name: 'Default', category: 'General', principled: {} },
    {
      name: 'Glossy Plastic',
      category: 'General',
      principled: { baseColor: hexToLinear('#c0392b'), roughness: 0.25, specularIorLevel: 0.6 },
    },
    {
      name: 'Matte Rubber',
      category: 'General',
      principled: { baseColor: [0.02, 0.02, 0.02], roughness: 0.95, diffuseRoughness: 0.4 },
    },
    {
      name: 'Ceramic',
      category: 'General',
      principled: {
        baseColor: [0.9, 0.88, 0.85],
        roughness: 0.15,
        coatWeight: 0.6,
        coatRoughness: 0.08,
      },
    },
    {
      name: 'Brushed Aluminium',
      category: 'Metal',
      principled: { baseColor: [0.91, 0.92, 0.92], metallic: 1, roughness: 0.35, anisotropic: 0.7 },
    },
    {
      name: 'Polished Gold',
      category: 'Metal',
      principled: { baseColor: [1, 0.71, 0.29], metallic: 1, roughness: 0.12 },
    },
    {
      name: 'Copper',
      category: 'Metal',
      principled: { baseColor: [0.95, 0.64, 0.54], metallic: 1, roughness: 0.25 },
    },
    {
      name: 'Glass',
      category: 'Transparent',
      principled: {
        baseColor: [1, 1, 1],
        roughness: 0.03,
        transmissionWeight: 1,
        ior: 1.5,
        alpha: 1,
      },
      blendMode: 'alphaBlend',
    },
    {
      name: 'Frosted Glass',
      category: 'Transparent',
      principled: {
        baseColor: [0.95, 0.97, 0.97],
        roughness: 0.45,
        transmissionWeight: 1,
        ior: 1.5,
      },
      blendMode: 'alphaBlend',
    },
    {
      name: 'Car Paint',
      category: 'Coated',
      principled: {
        baseColor: hexToLinear('#1d4ed8'),
        metallic: 0.9,
        roughness: 0.35,
        coatWeight: 1,
        coatRoughness: 0.04,
      },
    },
    {
      name: 'Skin',
      category: 'Organic',
      principled: {
        baseColor: hexToLinear('#e0ac8f'),
        roughness: 0.55,
        subsurfaceWeight: 0.7,
        subsurfaceRadius: [1, 0.35, 0.2],
        subsurfaceScale: 0.02,
        specularIorLevel: 0.4,
      },
      preview: 'sphere',
    },
    {
      name: 'Velvet',
      category: 'Fabric',
      principled: {
        baseColor: hexToLinear('#6d28d9'),
        roughness: 0.9,
        sheenWeight: 1,
        sheenRoughness: 0.45,
        sheenTint: hexToLinear('#c4b5fd'),
      },
      preview: 'cloth',
    },
    {
      name: 'Emission',
      category: 'Emissive',
      principled: {
        baseColor: [0, 0, 0],
        emissionColor: hexToLinear('#f59e0b'),
        emissionStrength: 4,
      },
    },
    {
      name: 'Soap Film',
      category: 'Transparent',
      principled: {
        baseColor: [1, 1, 1],
        roughness: 0.05,
        transmissionWeight: 0.9,
        thinFilmThickness: 450,
        thinFilmIor: 1.33,
      },
      blendMode: 'alphaBlend',
    },
  ];
}
