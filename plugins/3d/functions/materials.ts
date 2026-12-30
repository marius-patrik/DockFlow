import { normalizeImages } from './images';
import { normalizeNodeGroups } from './node-groups';
import type {
  BlenderMaterial,
  BlenderMaterialSlot,
  BlenderMesh,
  BlenderObject,
  BlenderPrincipledBsdf,
  BlenderSceneDocument,
  Vec3,
} from './scene-types';

/** Materials engine (slice 21, §8 shading core): material
 * data-blocks on the scene document, slots on objects, per-face
 * slot indices on meshes, the full Principled BSDF input set as
 * data, a built-in material library, deterministic preview SVG,
 * viewport (three.js MeshPhysicalMaterial) parameters and glTF
 * material mapping. Runs server-side for operators; the panel only
 * renders state. Shader-node graphs are the next §8 slice — these
 * values are the unconnected-socket defaults, as in Blender. */

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};

const color = (value: unknown, fallback: Vec3, max = 1): Vec3 => {
  if (!Array.isArray(value)) return [...fallback] as Vec3;
  return [0, 1, 2].map((i) => clamp(value[i], 0, max, fallback[i] as number)) as Vec3;
};

const hex = (value: unknown, fallback: string): string =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;

export function linearToHex(rgb: Vec3): string {
  const channel = (v: number) => {
    const s = Math.min(1, Math.max(0, v));
    const srgb = s <= 0.0031308 ? s * 12.92 : 1.055 * s ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`;
}

export function hexToLinear(value: string): Vec3 {
  const n = Number.parseInt(value.replace('#', ''), 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [channel((n >> 16) & 255), channel((n >> 8) & 255), channel(n & 255)];
}

/** Blender 4.x Principled BSDF defaults. */
export function defaultPrincipled(
  patch: Partial<BlenderPrincipledBsdf> = {},
): BlenderPrincipledBsdf {
  return normalizePrincipled({
    baseColor: [0.8, 0.8, 0.8],
    metallic: 0,
    roughness: 0.5,
    ior: 1.5,
    alpha: 1,
    normal: [0.5, 0.5, 1],
    weight: 1,
    diffuseRoughness: 0,
    subsurfaceWeight: 0,
    subsurfaceRadius: [1, 0.2, 0.1],
    subsurfaceScale: 0.05,
    subsurfaceAnisotropy: 0,
    subsurfaceIor: 1.4,
    specularIorLevel: 0.5,
    specularTint: [1, 1, 1],
    anisotropic: 0,
    anisotropicRotation: 0,
    transmissionWeight: 0,
    coatWeight: 0,
    coatRoughness: 0.03,
    coatIor: 1.5,
    coatTint: [1, 1, 1],
    coatNormal: [0.5, 0.5, 1],
    sheenWeight: 0,
    sheenRoughness: 0.5,
    sheenTint: [1, 1, 1],
    emissionColor: [0, 0, 0],
    emissionStrength: 1,
    thinFilmThickness: 0,
    thinFilmIor: 1.33,
    ...patch,
  });
}

export function normalizePrincipled(value: unknown): BlenderPrincipledBsdf {
  const p = (value ?? {}) as Partial<BlenderPrincipledBsdf>;
  const d = {
    baseColor: [0.8, 0.8, 0.8] as Vec3,
    normal: [0.5, 0.5, 1] as Vec3,
    white: [1, 1, 1] as Vec3,
    black: [0, 0, 0] as Vec3,
  };
  return {
    baseColor: color(p.baseColor, d.baseColor),
    metallic: clamp(p.metallic, 0, 1, 0),
    roughness: clamp(p.roughness, 0, 1, 0.5),
    ior: clamp(p.ior, 1, 10, 1.5),
    alpha: clamp(p.alpha, 0, 1, 1),
    normal: color(p.normal, d.normal),
    weight: clamp(p.weight, 0, 1, 1),
    diffuseRoughness: clamp(p.diffuseRoughness, 0, 1, 0),
    subsurfaceWeight: clamp(p.subsurfaceWeight, 0, 1, 0),
    subsurfaceRadius: color(p.subsurfaceRadius, [1, 0.2, 0.1], 100),
    subsurfaceScale: clamp(p.subsurfaceScale, 0, 100, 0.05),
    subsurfaceAnisotropy: clamp(p.subsurfaceAnisotropy, -1, 1, 0),
    subsurfaceIor: clamp(p.subsurfaceIor, 1, 10, 1.4),
    specularIorLevel: clamp(p.specularIorLevel, 0, 1, 0.5),
    specularTint: color(p.specularTint, d.white),
    anisotropic: clamp(p.anisotropic, 0, 1, 0),
    anisotropicRotation: clamp(p.anisotropicRotation, 0, 1, 0),
    transmissionWeight: clamp(p.transmissionWeight, 0, 1, 0),
    coatWeight: clamp(p.coatWeight, 0, 1, 0),
    coatRoughness: clamp(p.coatRoughness, 0, 1, 0.03),
    coatIor: clamp(p.coatIor, 1, 10, 1.5),
    coatTint: color(p.coatTint, d.white),
    coatNormal: color(p.coatNormal, d.normal),
    sheenWeight: clamp(p.sheenWeight, 0, 1, 0),
    sheenRoughness: clamp(p.sheenRoughness, 0, 1, 0.5),
    sheenTint: color(p.sheenTint, d.white),
    emissionColor: color(p.emissionColor, d.black),
    emissionStrength: clamp(p.emissionStrength, 0, 100000, 1),
    thinFilmThickness: clamp(p.thinFilmThickness, 0, 100000, 0),
    thinFilmIor: clamp(p.thinFilmIor, 1, 10, 1.33),
  };
}

export function defaultMaterial(
  id: string,
  name: string,
  patch: Partial<BlenderMaterial> = {},
): BlenderMaterial {
  const principled = defaultPrincipled(patch.principled);
  return normalizeMaterial({
    id,
    name,
    useNodes: true,
    blendMode: 'opaque',
    shadowMode: 'opaque',
    backfaceCulling: false,
    transparentShadow: false,
    passIndex: 0,
    lineArtAlpha: 1,
    displacementMethod: 'bump',
    displacementMidlevel: 0.5,
    displacementScale: 1,
    viewportColor: linearToHex(principled.baseColor),
    preview: 'sphere',
    fakeUser: false,
    ...patch,
    principled,
  });
}

const BLEND_MODES = ['opaque', 'alphaClip', 'alphaBlend', 'alphaHashed'] as const;
const SHADOW_MODES = ['opaque', 'alphaClip', 'alphaBlend', 'none'] as const;
const DISPLACEMENT = ['bump', 'displacement', 'both'] as const;
const PREVIEWS = ['sphere', 'cube', 'hair', 'cloth'] as const;

export function normalizeMaterial(value: unknown): BlenderMaterial {
  const m = (value ?? {}) as Partial<BlenderMaterial>;
  const principled = normalizePrincipled(m.principled);
  return {
    id: typeof m.id === 'string' && m.id ? m.id.slice(0, 100) : 'material',
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 200) : 'Material',
    useNodes: m.useNodes !== false,
    principled,
    blendMode: BLEND_MODES.includes(m.blendMode as never) ? (m.blendMode as never) : 'opaque',
    shadowMode: SHADOW_MODES.includes(m.shadowMode as never) ? (m.shadowMode as never) : 'opaque',
    backfaceCulling: m.backfaceCulling === true,
    transparentShadow: m.transparentShadow === true,
    passIndex: Math.round(clamp(m.passIndex, 0, 100000, 0)),
    lineArtAlpha: clamp(m.lineArtAlpha, 0, 1, 1),
    displacementMethod: DISPLACEMENT.includes(m.displacementMethod as never)
      ? (m.displacementMethod as never)
      : 'bump',
    displacementMidlevel: clamp(m.displacementMidlevel, -10, 10, 0.5),
    displacementScale: clamp(m.displacementScale, -100, 100, 1),
    viewportColor: hex(m.viewportColor, linearToHex(principled.baseColor)),
    preview: PREVIEWS.includes(m.preview as never) ? (m.preview as never) : 'sphere',
    fakeUser: m.fakeUser === true,
    // Node tree shape is normalised by shader-nodes.ts on use;
    // preserve it verbatim here so saves never strip the graph.
    ...(m.nodeTree && Array.isArray(m.nodeTree.nodes) && Array.isArray(m.nodeTree.links)
      ? { nodeTree: m.nodeTree }
      : {}),
    // Paint slots (slice 23) are cleaned against image data-blocks
    // by normalizeImages; preserve them verbatim here.
    ...(Array.isArray(m.paintSlots) ? { paintSlots: m.paintSlots } : {}),
    ...(typeof m.activePaintSlot === 'number' ? { activePaintSlot: m.activePaintSlot } : {}),
  };
}

/** Junk-tolerant document normalisation: unique ids/names, slots
 * pointing at real materials, face indices aligned + in range. */
export function normalizeMaterials(document: BlenderSceneDocument): BlenderMaterial[] {
  const seen = new Set<string>();
  const materials: BlenderMaterial[] = [];
  for (const raw of document.materials ?? []) {
    const material = normalizeMaterial(raw);
    if (seen.has(material.id)) continue;
    seen.add(material.id);
    materials.push(material);
  }
  document.materials = materials;
  normalizeImages(document);
  normalizeNodeGroups(document);
  for (const object of document.objects) normalizeObjectSlots(object, materials);
  return materials;
}

export function normalizeObjectSlots(
  object: BlenderObject,
  materials: BlenderMaterial[],
): BlenderMaterialSlot[] {
  const ids = new Set(materials.map((m) => m.id));
  const slots = (object.materialSlots ?? []).slice(0, 256).map((slot) => ({
    materialId: slot?.materialId && ids.has(slot.materialId) ? slot.materialId : null,
    link: slot?.link === 'object' ? ('object' as const) : ('data' as const),
  }));
  object.materialSlots = slots;
  object.activeMaterialSlot = Math.min(
    Math.max(0, Math.round(object.activeMaterialSlot ?? 0)),
    Math.max(0, slots.length - 1),
  );
  if (object.mesh) normalizeFaceMaterialIndices(object.mesh, slots.length);
  return slots;
}

export function normalizeFaceMaterialIndices(mesh: BlenderMesh, slotCount: number): number[] {
  const current = mesh.faceMaterialIndices ?? [];
  const indices = mesh.faces.map((_, i) =>
    slotCount === 0 ? 0 : Math.min(slotCount - 1, Math.max(0, Math.round(current[i] ?? 0))),
  );
  mesh.faceMaterialIndices = indices;
  return indices;
}

export function uniqueMaterialName(materials: BlenderMaterial[], base: string): string {
  const names = new Set(materials.map((m) => m.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}

export interface MaterialLibraryEntry {
  name: string;
  category: string;
  principled: Partial<BlenderPrincipledBsdf>;
  blendMode?: BlenderMaterial['blendMode'];
  preview?: BlenderMaterial['preview'];
}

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

export type MaterialOperator =
  'duplicate' | 'delete' | 'purgeUnused' | 'makeSingleUser' | 'toggleFakeUser';

export interface MaterialStatistics {
  materialCount: number;
  slotCount: number;
  assignedFaces: number;
  materials: Array<{
    id: string;
    name: string;
    users: number;
    slots: number;
    faces: number;
    fakeUser: boolean;
  }>;
}

export function materialStatistics(document: BlenderSceneDocument): MaterialStatistics {
  const materials = normalizeMaterials(document);
  const rows = materials.map((material) => {
    let slots = 0;
    let faces = 0;
    const users = new Set<string>();
    for (const object of document.objects) {
      const objectSlots = object.materialSlots ?? [];
      objectSlots.forEach((slot, slotIndex) => {
        if (slot.materialId !== material.id) return;
        slots++;
        users.add(object.id);
        if (object.mesh) {
          for (const index of object.mesh.faceMaterialIndices ?? []) {
            if (index === slotIndex) faces++;
          }
        }
      });
    }
    return {
      id: material.id,
      name: material.name,
      users: users.size,
      slots,
      faces,
      fakeUser: material.fakeUser,
    };
  });
  return {
    materialCount: materials.length,
    slotCount: document.objects.reduce((sum, o) => sum + (o.materialSlots?.length ?? 0), 0),
    assignedFaces: rows.reduce((sum, r) => sum + r.faces, 0),
    materials: rows,
  };
}

/** Faces of an object using a slot (Select by Material). */
export function selectFacesBySlot(object: BlenderObject, slotIndex: number): number[] {
  if (!object.mesh) return [];
  const indices = normalizeFaceMaterialIndices(object.mesh, object.materialSlots?.length ?? 0);
  return indices.flatMap((index, face) => (index === slotIndex ? [face] : []));
}

export function assignFacesToSlot(
  object: BlenderObject,
  slotIndex: number,
  faces?: number[],
): number {
  if (!object.mesh) throw new Error('Object has no editable mesh (convert it first)');
  const slotCount = object.materialSlots?.length ?? 0;
  if (slotIndex < 0 || slotIndex >= slotCount) throw new Error('Material slot does not exist');
  const indices = normalizeFaceMaterialIndices(object.mesh, slotCount);
  const targets = faces?.length ? faces : indices.map((_, i) => i);
  let assigned = 0;
  for (const face of targets) {
    if (face >= 0 && face < indices.length) {
      indices[face] = slotIndex;
      assigned++;
    }
  }
  object.mesh.faceMaterialIndices = indices;
  object.activeMaterialSlot = slotIndex;
  return assigned;
}

export type MaterialSlotOperator =
  | 'add'
  | 'remove'
  | 'setActive'
  | 'assignMaterial'
  | 'moveUp'
  | 'moveDown'
  | 'copyFromObject'
  | 'linkFromObject';

/** Slot operators; face indices remap so assignments survive
 * remove/move, exactly like Blender slot editing. */
export function applySlotOperator(
  document: BlenderSceneDocument,
  object: BlenderObject,
  operator: MaterialSlotOperator,
  options: {
    slotIndex?: number | undefined;
    materialId?: string | null | undefined;
    sourceObjectId?: string | undefined;
  } = {},
): BlenderMaterialSlot[] {
  const materials = normalizeMaterials(document);
  const slots = normalizeObjectSlots(object, materials);
  const index = options.slotIndex ?? object.activeMaterialSlot ?? 0;
  const remapFaces = (map: (old: number) => number) => {
    if (!object.mesh) return;
    const indices = normalizeFaceMaterialIndices(object.mesh, slots.length);
    object.mesh.faceMaterialIndices = indices.map(map);
  };
  switch (operator) {
    case 'add': {
      const materialId =
        options.materialId && materials.some((m) => m.id === options.materialId)
          ? options.materialId
          : null;
      slots.push({ materialId, link: 'data' });
      object.activeMaterialSlot = slots.length - 1;
      break;
    }
    case 'remove': {
      if (index < 0 || index >= slots.length) throw new Error('Material slot does not exist');
      slots.splice(index, 1);
      remapFaces((old) => (old === index ? 0 : old > index ? old - 1 : old));
      object.activeMaterialSlot = Math.min(index, Math.max(0, slots.length - 1));
      break;
    }
    case 'setActive': {
      if (index < 0 || index >= slots.length) throw new Error('Material slot does not exist');
      object.activeMaterialSlot = index;
      break;
    }
    case 'assignMaterial': {
      if (index < 0 || index >= slots.length) throw new Error('Material slot does not exist');
      const materialId = options.materialId ?? null;
      if (materialId !== null && !materials.some((m) => m.id === materialId)) {
        throw new Error('Material does not exist');
      }
      (slots[index] as BlenderMaterialSlot).materialId = materialId;
      object.activeMaterialSlot = index;
      break;
    }
    case 'moveUp':
    case 'moveDown': {
      const target = operator === 'moveUp' ? index - 1 : index + 1;
      if (index < 0 || index >= slots.length || target < 0 || target >= slots.length) break;
      const [moved] = slots.splice(index, 1);
      slots.splice(target, 0, moved as BlenderMaterialSlot);
      remapFaces((old) => (old === index ? target : old === target ? index : old));
      object.activeMaterialSlot = target;
      break;
    }
    case 'copyFromObject':
    case 'linkFromObject': {
      const source = document.objects.find((o) => o.id === options.sourceObjectId);
      if (!source) throw new Error('Source object does not exist');
      const sourceSlots = normalizeObjectSlots(source, materials);
      object.materialSlots = sourceSlots.map((slot) => ({
        materialId: slot.materialId,
        link: operator === 'linkFromObject' ? 'object' : slot.link,
      }));
      object.activeMaterialSlot = Math.min(
        source.activeMaterialSlot ?? 0,
        Math.max(0, object.materialSlots.length - 1),
      );
      if (object.mesh) {
        normalizeFaceMaterialIndices(object.mesh, object.materialSlots.length);
      }
      return object.materialSlots;
    }
  }
  object.materialSlots = slots;
  if (object.mesh) normalizeFaceMaterialIndices(object.mesh, slots.length);
  return slots;
}

/** Deterministic preview thumbnail (sphere/cube/hair/cloth):
 * radial shading from base colour, roughness highlight size,
 * metallic tint, emission glow, alpha checker. */
export function materialPreviewSvg(material: BlenderMaterial, size = 160): string {
  const p = material.principled;
  const base = linearToHex(p.baseColor);
  const emission = linearToHex(p.emissionColor);
  const glow = Math.min(1, p.emissionStrength / 5) * Math.max(...p.emissionColor);
  const highlight = 12 + (1 - p.roughness) * 30;
  const id = `m${Math.abs([...material.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7))}`;
  const shape =
    material.preview === 'cube'
      ? `<rect x="28" y="28" width="104" height="104" rx="6" fill="url(#${id})"/>`
      : material.preview === 'cloth'
        ? `<path d="M20 110 Q55 55 80 95 T140 70 L140 135 L20 135 Z" fill="url(#${id})"/>`
        : material.preview === 'hair'
          ? Array.from({ length: 24 }, (_, i) => {
              const x = 30 + i * 4.4;
              return `<path d="M${x} 25 Q${x + 14} 80 ${x - 4} 138" stroke="${base}" stroke-width="3" fill="none" opacity="${0.45 + (i % 5) * 0.11}"/>`;
            }).join('')
          : `<circle cx="80" cy="80" r="56" fill="url(#${id})"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 160 160">`,
    `<defs><radialGradient id="${id}" cx="35%" cy="30%" r="80%">`,
    `<stop offset="0%" stop-color="#ffffff" stop-opacity="${0.25 + (1 - p.roughness) * 0.55}"/>`,
    `<stop offset="${highlight}%" stop-color="${base}"/>`,
    `<stop offset="100%" stop-color="#000000" stop-opacity="0.55"/>`,
    `</radialGradient></defs>`,
    `<rect width="160" height="160" fill="#888" opacity="0.18"/>`,
    glow > 0.02
      ? `<circle cx="80" cy="80" r="66" fill="${emission}" opacity="${glow * 0.45}"/>`
      : '',
    `<g opacity="${Math.max(0.08, p.alpha * (1 - p.transmissionWeight * 0.55))}">${shape}</g>`,
    p.coatWeight > 0
      ? `<ellipse cx="58" cy="48" rx="26" ry="14" fill="#fff" opacity="${p.coatWeight * 0.35}"/>`
      : '',
    `</svg>`,
  ].join('');
}

/** three.js MeshPhysicalMaterial parameters for the viewport. */
export function materialViewportParams(material: BlenderMaterial) {
  const p = material.principled;
  return {
    color: linearToHex(p.baseColor),
    metalness: p.metallic,
    roughness: p.roughness,
    ior: p.ior,
    alpha: p.alpha,
    transmission: p.transmissionWeight,
    thickness: p.subsurfaceWeight > 0 ? p.subsurfaceScale * 10 : 0,
    attenuationColor: linearToHex(p.subsurfaceRadius.map((v) => Math.min(1, v)) as Vec3),
    specularIntensity: p.specularIorLevel * 2,
    specularColor: linearToHex(p.specularTint),
    clearcoat: p.coatWeight,
    clearcoatRoughness: p.coatRoughness,
    sheen: p.sheenWeight,
    sheenRoughness: p.sheenRoughness,
    sheenColor: linearToHex(p.sheenTint),
    emissive: linearToHex(p.emissionColor),
    emissiveIntensity: p.emissionStrength,
    iridescence: p.thinFilmThickness > 0 ? 1 : 0,
    iridescenceIOR: p.thinFilmIor,
    iridescenceThicknessRange: [
      Math.max(0, p.thinFilmThickness - 50),
      p.thinFilmThickness + 50,
    ] as [number, number],
    anisotropy: p.anisotropic,
    anisotropyRotation: p.anisotropicRotation * Math.PI * 2,
    transparent: material.blendMode !== 'opaque' || p.alpha < 1 || p.transmissionWeight > 0,
    alphaTest: material.blendMode === 'alphaClip' ? 0.5 : 0,
    side: material.backfaceCulling ? ('front' as const) : ('double' as const),
  };
}

/** glTF 2.0 material: core PBR + KHR extensions where Principled
 * inputs map, full input set preserved in extras. */
export function materialToGltf(material: BlenderMaterial) {
  const p = material.principled;
  const extensions: Record<string, unknown> = {};
  if (p.transmissionWeight > 0) {
    extensions.KHR_materials_transmission = { transmissionFactor: p.transmissionWeight };
  }
  if (p.ior !== 1.5) extensions.KHR_materials_ior = { ior: p.ior };
  if (p.coatWeight > 0) {
    extensions.KHR_materials_clearcoat = {
      clearcoatFactor: p.coatWeight,
      clearcoatRoughnessFactor: p.coatRoughness,
    };
  }
  if (p.sheenWeight > 0) {
    extensions.KHR_materials_sheen = {
      sheenColorFactor: p.sheenTint.map((v) => v * p.sheenWeight),
      sheenRoughnessFactor: p.sheenRoughness,
    };
  }
  if (p.specularIorLevel !== 0.5 || p.specularTint.some((v) => v !== 1)) {
    extensions.KHR_materials_specular = {
      specularFactor: p.specularIorLevel * 2,
      specularColorFactor: p.specularTint,
    };
  }
  if (p.thinFilmThickness > 0) {
    extensions.KHR_materials_iridescence = {
      iridescenceFactor: 1,
      iridescenceIor: p.thinFilmIor,
      iridescenceThicknessMinimum: Math.max(0, p.thinFilmThickness - 50),
      iridescenceThicknessMaximum: p.thinFilmThickness + 50,
    };
  }
  return {
    name: material.name,
    pbrMetallicRoughness: {
      baseColorFactor: [...p.baseColor, p.alpha],
      metallicFactor: p.metallic,
      roughnessFactor: p.roughness,
    },
    emissiveFactor: p.emissionColor.map((v) => Math.min(1, v * p.emissionStrength)),
    alphaMode:
      material.blendMode === 'alphaClip'
        ? 'MASK'
        : material.blendMode === 'opaque' && p.alpha >= 1
          ? 'OPAQUE'
          : 'BLEND',
    ...(material.blendMode === 'alphaClip' ? { alphaCutoff: 0.5 } : {}),
    doubleSided: !material.backfaceCulling,
    ...(Object.keys(extensions).length ? { extensions } : {}),
    extras: {
      dockflowMaterial: {
        id: material.id,
        principled: p,
        blendMode: material.blendMode,
        shadowMode: material.shadowMode,
        passIndex: material.passIndex,
        displacementMethod: material.displacementMethod,
      },
    },
  };
}
