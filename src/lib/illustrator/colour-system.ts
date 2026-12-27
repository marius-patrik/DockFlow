import { parseCssColor } from '../color/parse-css-color';
import { rgbaToHex } from '../color/rgba-to-hex';
import { mapDocumentColors, paintBaseColor, usedColors } from './appearance';
import {
  cmykToHex,
  grayscaleHex,
  type HarmonyRule,
  harmonyColors,
  hexToCmyk,
  hexToHsb,
  hexToLab,
  hsbToHex,
  invertHex,
  saturateHex,
  tintHex,
} from './colour';
import {
  type Appearance,
  type ColorGroup,
  newId,
  nodeBounds,
  type Paint,
  type Swatch,
  type SwatchColorMode,
  type VectorDocument,
  type VectorNode,
} from './model';

/** Colour system depth (slice 21, parity §8): colour definition in
 * every mode, swatch libraries/groups/tints/registration, Colour
 * Guide variations, Recolor Artwork and Edit Colours. Pure functions
 * shared by the panel and the server router (auto-MCP). */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

// --- Colour definition ----------------------------------------------------
export const COLOR_MODES: SwatchColorMode[] = ['cmyk', 'rgb', 'hsb', 'web', 'lab', 'grayscale'];

/** Lab (D65) → hex; channels clamp into sRGB (see labInGamut). */
export function labToHex(l: number, a: number, b: number): string {
  const fy = (l + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (f: number) => (f ** 3 > 0.008856 ? f ** 3 : (f - 16 / 116) / 7.787);
  const x = inv(fx) * 0.95047;
  const y = l > 903.3 * 0.008856 ? fy ** 3 : l / 903.3;
  const z = inv(fz) * 1.08883;
  const linear = [
    x * 3.2406 + y * -1.5372 + z * -0.4986,
    x * -0.9689 + y * 1.8758 + z * 0.0415,
    x * 0.0557 + y * -0.204 + z * 1.057,
  ];
  const [r, g, bl] = linear.map((v) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055;
    return clamp(s, 0, 1) * 255;
  });
  return rgbaToHex({ r, g, b: bl, a: 1 });
}
/** True when the Lab colour sits inside the sRGB gamut. */
export function labInGamut(l: number, a: number, b: number): boolean {
  const back = hexToLab(labToHex(l, a, b));
  return Math.hypot(back.l - l, back.a - a, back.b - b) < 1.5;
}
export function webSafeHex(color: string): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const snap = (v: number) => Math.round(v / 51) * 51;
  return rgbaToHex({ r: snap(rgba.r), g: snap(rgba.g), b: snap(rgba.b), a: 1 });
}
/** Define a colour from mode values → resolved hex. */
export function defineColor(mode: SwatchColorMode, values: number[]): string {
  const v = values.map((n) => (Number.isFinite(n) ? n : 0));
  switch (mode) {
    case 'cmyk':
      return cmykToHex({ c: v[0] ?? 0, m: v[1] ?? 0, y: v[2] ?? 0, k: v[3] ?? 0 });
    case 'rgb':
      return rgbaToHex({
        r: clamp(v[0] ?? 0, 0, 255),
        g: clamp(v[1] ?? 0, 0, 255),
        b: clamp(v[2] ?? 0, 0, 255),
        a: 1,
      });
    case 'web':
      return webSafeHex(defineColor('rgb', v));
    case 'hsb':
      return hsbToHex({ h: v[0] ?? 0, s: v[1] ?? 0, b: v[2] ?? 0 });
    case 'lab':
      return labToHex(
        clamp(v[0] ?? 0, 0, 100),
        clamp(v[1] ?? 0, -128, 127),
        clamp(v[2] ?? 0, -128, 127),
      );
    case 'grayscale': {
      const g = clamp(v[0] ?? 0, 0, 100);
      const channel = Math.round(255 * (1 - g / 100));
      return rgbaToHex({ r: channel, g: channel, b: channel, a: 1 });
    }
  }
}
/** Read a colour's values in a definition mode. */
export function colorValues(color: string, mode: SwatchColorMode): number[] {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  switch (mode) {
    case 'cmyk': {
      const { c, m, y, k } = hexToCmyk(color);
      return [c, m, y, k].map(round2);
    }
    case 'rgb':
    case 'web': {
      const hex = mode === 'web' ? webSafeHex(color) : color;
      const parsed = parseCssColor(hex) ?? rgba;
      return [parsed.r, parsed.g, parsed.b];
    }
    case 'hsb': {
      const { h, s, b } = hexToHsb(color);
      return [h, s, b].map(round2);
    }
    case 'lab': {
      const { l, a, b } = hexToLab(color);
      return [l, a, b].map(round2);
    }
    case 'grayscale': {
      const gray = parseCssColor(grayscaleHex(color)) ?? rgba;
      return [round2((1 - gray.r / 255) * 100)];
    }
  }
}
/** Print gamut warning: saturated RGB colours CMYK cannot reach. */
export function gamutWarning(color: string): string | null {
  const { s, b } = hexToHsb(color);
  const cmyk = hexToCmyk(color);
  const totalInk = cmyk.c + cmyk.m + cmyk.y + cmyk.k;
  if (s > 85 && b > 75) return 'Out of CMYK gamut — will dull in print';
  if (totalInk > 300) return `Total ink ${Math.round(totalInk)}% exceeds 300%`;
  return null;
}

// --- Swatch operations ------------------------------------------------------
export function sortSwatches(swatches: Swatch[], sort: 'name' | 'kind' | 'none'): Swatch[] {
  if (sort === 'name') return [...swatches].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'kind') {
    const rank = { process: 0, spot: 1, gradient: 2, pattern: 3 } as const;
    return [...swatches].sort(
      (a, b) => rank[a.kind] - rank[b.kind] || a.name.localeCompare(b.name),
    );
  }
  return swatches;
}
/** Resolved colour of a swatch, following tint parents live. */
export function resolveSwatchColor(doc: VectorDocument, swatch: Swatch): string {
  if (swatch.tintOf) {
    const parent = doc.swatches.find((s) => s.id === swatch.tintOf);
    if (parent) return tintHex(parent.color, swatch.tint ?? 100);
  }
  return swatch.color;
}
export function duplicateSwatch(doc: VectorDocument, swatchId: string): VectorDocument {
  const source = doc.swatches.find((s) => s.id === swatchId);
  if (!source) return doc;
  const copy = { ...structuredClone(source), id: newId('swatch'), name: `${source.name} copy` };
  const index = doc.swatches.findIndex((s) => s.id === swatchId);
  const swatches = [...doc.swatches];
  swatches.splice(index + 1, 0, copy);
  return { ...doc, swatches };
}
function mapPaintSwatchIds(paint: Paint, repoint: Map<string, string>): Paint {
  if (paint.type === 'solid' && paint.swatchId && repoint.has(paint.swatchId))
    return { ...paint, swatchId: repoint.get(paint.swatchId) };
  if (paint.type === 'gradient')
    return {
      ...paint,
      stops: paint.stops.map((s) =>
        s.swatchId && repoint.has(s.swatchId) ? { ...s, swatchId: repoint.get(s.swatchId) } : s,
      ),
    };
  return paint;
}
function mapNodePaints(
  nodes: VectorNode[],
  fn: (paint: Paint) => Paint,
  appearanceFn?: (appearance: Appearance) => Appearance,
): VectorNode[] {
  return nodes.map((node) => {
    const appearance = appearanceFn
      ? appearanceFn(node.appearance)
      : {
          ...node.appearance,
          items: node.appearance.items.map((item) => ({ ...item, paint: fn(item.paint) })),
        };
    if (node.kind === 'group')
      return {
        ...node,
        appearance,
        children: mapNodePaints(node.children, fn, appearanceFn),
        opacityMask: node.opacityMask
          ? { ...node.opacityMask, nodes: mapNodePaints(node.opacityMask.nodes, fn, appearanceFn) }
          : undefined,
      };
    return { ...node, appearance };
  });
}
/** Merge swatches into a keeper: artwork links repoint, merged removed. */
export function mergeSwatches(
  doc: VectorDocument,
  keepId: string,
  mergeIds: string[],
): VectorDocument {
  const keeper = doc.swatches.find((s) => s.id === keepId);
  if (!keeper) return doc;
  const merged = mergeIds.filter((id) => id !== keepId && doc.swatches.some((s) => s.id === id));
  if (merged.length === 0) return doc;
  const repoint = new Map(merged.map((id) => [id, keepId]));
  return {
    ...doc,
    nodes: mapNodePaints(doc.nodes, (paint) => mapPaintSwatchIds(paint, repoint)),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, (paint) => mapPaintSwatchIds(paint, repoint)),
    })),
    swatches: doc.swatches
      .filter((s) => !merged.includes(s.id))
      .map((s) => (s.tintOf && repoint.has(s.tintOf) ? { ...s, tintOf: keepId } : s)),
    colorGroups: (doc.colorGroups ?? []).map((g) => ({
      ...g,
      swatchIds: [...new Set(g.swatchIds.map((id) => repoint.get(id) ?? id))],
    })),
  };
}
export interface SwatchOptionsPatch {
  name?: string | undefined;
  kind?: Swatch['kind'] | undefined;
  global?: boolean | undefined;
  colorMode?: SwatchColorMode | undefined;
  values?: number[] | undefined;
  alternate?: { mode: 'lab' | 'cmyk'; values: number[] } | undefined;
  tint?: number | undefined;
}
/** Swatch Options dialog semantics: definition edits redefine the hex. */
export function setSwatchOptions(
  doc: VectorDocument,
  swatchId: string,
  patch: SwatchOptionsPatch,
): VectorDocument {
  return {
    ...doc,
    swatches: doc.swatches.map((s) => {
      if (s.id !== swatchId) return s;
      const next: Swatch = { ...s, ...patch };
      if (patch.values && (patch.colorMode ?? s.colorMode))
        next.color = defineColor(patch.colorMode ?? (s.colorMode as SwatchColorMode), patch.values);
      if (s.tintOf && patch.tint !== undefined) {
        const parent = doc.swatches.find((p) => p.id === s.tintOf);
        if (parent) next.color = tintHex(parent.color, clamp(patch.tint, 0, 100));
        next.tint = clamp(patch.tint, 0, 100);
      }
      return next;
    }),
  };
}
/** Create a tint swatch of a global/spot parent. */
export function createTintSwatch(
  doc: VectorDocument,
  parentId: string,
  tint: number,
): { document: VectorDocument; swatch: Swatch | null } {
  const parent = doc.swatches.find((s) => s.id === parentId);
  if (!parent || parent.kind === 'gradient' || parent.kind === 'pattern')
    return { document: doc, swatch: null };
  const clamped = clamp(tint, 0, 100);
  const swatch: Swatch = {
    id: newId('swatch'),
    name: `${parent.name} ${Math.round(clamped)}%`,
    color: tintHex(parent.color, clamped),
    kind: parent.kind,
    global: true,
    tintOf: parent.id,
    tint: clamped,
    ...(parent.group ? { group: parent.group } : {}),
  };
  return { document: { ...doc, swatches: [...doc.swatches, swatch] }, swatch };
}
/** Registration (all plates) + None swatches, added once. */
export function ensureRegistrationAndNone(doc: VectorDocument): VectorDocument {
  const swatches = [...doc.swatches];
  if (!swatches.some((s) => s.registration))
    swatches.unshift({
      id: 'swatch-registration',
      name: 'Registration',
      color: '#000000',
      kind: 'spot',
      global: true,
      registration: true,
      colorMode: 'cmyk',
      values: [100, 100, 100, 100],
    });
  if (!swatches.some((s) => s.name === 'None' && s.kind === 'process' && !s.global))
    swatches.unshift({
      id: 'swatch-none',
      name: 'None',
      color: '#ffffff',
      kind: 'process',
      global: false,
    });
  return { ...doc, swatches };
}

// --- Libraries ---------------------------------------------------------------
export interface SwatchLibrary {
  id: string;
  name: string;
  swatches: { name: string; color: string; kind?: 'process' | 'spot' }[];
}
const lib = (
  id: string,
  name: string,
  entries: [string, string][],
  kind: 'process' | 'spot' = 'process',
): SwatchLibrary => ({
  id,
  name,
  swatches: entries.map(([swatchName, color]) => ({ name: swatchName, color, kind })),
});
/** Built-in libraries as data. Licensed books (Pantone/HKS/DIC/Toyo/
 * Trumatch/Focoltone/ANPA) are a licensing decision — not shipped. */
export const SWATCH_LIBRARIES: SwatchLibrary[] = [
  lib('nature', 'Nature', [
    ['Forest', '#1b4332'],
    ['Moss', '#52796f'],
    ['Sage', '#95a58a'],
    ['Fern', '#40916c'],
    ['Sky', '#74c0fc'],
    ['Ocean', '#1864ab'],
    ['Sand', '#e6ccb2'],
    ['Clay', '#b08968'],
    ['Bark', '#5f4636'],
    ['Stone', '#868e96'],
  ]),
  lib('food', 'Food', [
    ['Tomato', '#e03131'],
    ['Carrot', '#fd7e14'],
    ['Lemon', '#ffd43b'],
    ['Avocado', '#66a80f'],
    ['Berry', '#862e9c'],
    ['Chocolate', '#5f3dc4'],
    ['Cream', '#fff4e6'],
    ['Coffee', '#4b2e2b'],
    ['Mint', '#63e6be'],
    ['Peach', '#ffa8a8'],
  ]),
  lib('web', 'Web', [
    ['Web Red', '#ff0000'],
    ['Web Green', '#00ff00'],
    ['Web Blue', '#0000ff'],
    ['Web Cyan', '#00ffff'],
    ['Web Magenta', '#ff00ff'],
    ['Web Yellow', '#ffff00'],
    ['Web Grey', '#808080'],
    ['Web Silver', '#c0c0c0'],
    ['Web Navy', '#000080'],
    ['Web Teal', '#008080'],
  ]),
  lib('earth', 'Earth tones', [
    ['Terracotta', '#c1666b'],
    ['Ochre', '#d4a017'],
    ['Umber', '#635147'],
    ['Sienna', '#a0522d'],
    ['Olive', '#808000'],
    ['Khaki', '#bdb76b'],
    ['Rust', '#b7410e'],
    ['Slate', '#4a5568'],
  ]),
  lib('skin', 'Skin tones', [
    ['Skin 1', '#ffe0bd'],
    ['Skin 2', '#f1c27d'],
    ['Skin 3', '#e0ac69'],
    ['Skin 4', '#c68642'],
    ['Skin 5', '#8d5524'],
    ['Skin 6', '#5c3a21'],
  ]),
  lib('pastels', 'Pastels', [
    ['Pastel Pink', '#ffd6e0'],
    ['Pastel Peach', '#ffe5d4'],
    ['Pastel Yellow', '#fff3b0'],
    ['Pastel Mint', '#d8f3dc'],
    ['Pastel Blue', '#caf0f8'],
    ['Pastel Lilac', '#e0c3fc'],
  ]),
  lib(
    'neons',
    'Neons',
    [
      ['Neon Pink', '#ff2e88'],
      ['Neon Orange', '#ff6d00'],
      ['Neon Yellow', '#eaff00'],
      ['Neon Green', '#39ff14'],
      ['Neon Cyan', '#00e5ff'],
      ['Neon Violet', '#7c4dff'],
    ],
    'spot',
  ),
  lib(
    'metallics',
    'Metallics',
    [
      ['Gold', '#c9a227'],
      ['Silver', '#c0c0c0'],
      ['Bronze', '#a97142'],
      ['Copper', '#b87333'],
      ['Pewter', '#8a9199'],
      ['Rose Gold', '#b76e79'],
    ],
    'spot',
  ),
  lib('cmyk-book', 'CMYK process book', [
    ['CMYK 100C', '#00a3e0'],
    ['CMYK 100M', '#e6007e'],
    ['CMYK 100Y', '#ffed00'],
    ['CMYK 100K', '#000000'],
    ['CMYK Rich Black', '#1a1a2e'],
    ['CMYK Warm Grey', '#8a817c'],
    ['CMYK Cool Grey', '#7d8590'],
    ['CMYK Reflex Blue', '#001489'],
  ]),
];
export function openSwatchLibrary(doc: VectorDocument, libraryId: string): VectorDocument {
  const library = SWATCH_LIBRARIES.find((l) => l.id === libraryId);
  if (!library) return doc;
  const existing = new Set(doc.swatches.map((s) => `${s.name}|${s.color.toLowerCase()}`));
  const added = library.swatches
    .filter((s) => !existing.has(`${s.name}|${s.color.toLowerCase()}`))
    .map((s) => ({
      id: newId('swatch'),
      name: s.name,
      color: s.color,
      kind: s.kind ?? ('process' as const),
      global: s.kind === 'spot',
      library: library.name,
      group: library.name,
    }));
  return { ...doc, swatches: [...doc.swatches, ...added] };
}
export function exportSwatchLibrary(doc: VectorDocument, name = 'Swatch library'): string {
  return JSON.stringify(
    {
      format: 'dockflow-swatch-library',
      version: 1,
      name,
      swatches: doc.swatches.map((s) => ({
        name: s.name,
        color: s.color,
        kind: s.kind,
        global: s.global,
        colorMode: s.colorMode,
        values: s.values,
        alternate: s.alternate,
        group: s.group,
      })),
    },
    null,
    2,
  );
}
export function importSwatchLibrary(doc: VectorDocument, json: string): VectorDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Swatch library is not valid JSON');
  }
  const record = parsed as Record<string, unknown>;
  if (record.format !== 'dockflow-swatch-library' || !Array.isArray(record.swatches))
    throw new Error('Not a dockflow-swatch-library file');
  const name = typeof record.name === 'string' ? record.name : 'Imported library';
  const existing = new Set(doc.swatches.map((s) => `${s.name}|${s.color.toLowerCase()}`));
  const added: Swatch[] = [];
  for (const raw of record.swatches as Record<string, unknown>[]) {
    if (typeof raw.name !== 'string' || typeof raw.color !== 'string') continue;
    if (!parseCssColor(raw.color)) continue;
    if (existing.has(`${raw.name}|${raw.color.toLowerCase()}`)) continue;
    added.push({
      id: newId('swatch'),
      name: raw.name,
      color: raw.color,
      kind: ['process', 'spot', 'gradient', 'pattern'].includes(raw.kind as string)
        ? (raw.kind as Swatch['kind'])
        : 'process',
      global: raw.global === true,
      library: name,
      group: typeof raw.group === 'string' ? raw.group : name,
    });
  }
  return { ...doc, swatches: [...doc.swatches, ...added] };
}
export function setPersistentLibrary(
  doc: VectorDocument,
  name: string,
  persistent: boolean,
): VectorDocument {
  const current = new Set(doc.persistentSwatchLibraries ?? []);
  if (persistent) current.add(name);
  else current.delete(name);
  return { ...doc, persistentSwatchLibraries: [...current] };
}

// --- Colour groups -------------------------------------------------------------
export function createColorGroup(
  doc: VectorDocument,
  name: string,
  swatchIds: string[],
): { document: VectorDocument; group: ColorGroup } {
  const ids = new Set(doc.swatches.map((s) => s.id));
  const group: ColorGroup = {
    id: newId('color-group'),
    name: name.trim() || 'Colour group',
    swatchIds: swatchIds.filter((id) => ids.has(id)),
  };
  return { document: { ...doc, colorGroups: [...(doc.colorGroups ?? []), group] }, group };
}
export function renameColorGroup(
  doc: VectorDocument,
  groupId: string,
  name: string,
): VectorDocument {
  return {
    ...doc,
    colorGroups: (doc.colorGroups ?? []).map((g) =>
      g.id === groupId ? { ...g, name: name.trim() || g.name } : g,
    ),
  };
}
export function deleteColorGroup(doc: VectorDocument, groupId: string): VectorDocument {
  return { ...doc, colorGroups: (doc.colorGroups ?? []).filter((g) => g.id !== groupId) };
}
export function addSwatchesToGroup(
  doc: VectorDocument,
  groupId: string,
  swatchIds: string[],
): VectorDocument {
  const ids = new Set(doc.swatches.map((s) => s.id));
  return {
    ...doc,
    colorGroups: (doc.colorGroups ?? []).map((g) =>
      g.id === groupId
        ? {
            ...g,
            swatchIds: [...new Set([...g.swatchIds, ...swatchIds.filter((id) => ids.has(id))])],
          }
        : g,
    ),
  };
}
/** Harmony-linked group: members regenerate from the base (first member). */
export function regenerateHarmonyGroup(doc: VectorDocument, groupId: string): VectorDocument {
  const group = (doc.colorGroups ?? []).find((g) => g.id === groupId);
  if (!group?.harmony) return doc;
  const members = group.swatchIds
    .map((id) => doc.swatches.find((s) => s.id === id))
    .filter((s): s is Swatch => Boolean(s));
  if (members.length < 2) return doc;
  const colors = harmonyColors(members[0].color, group.harmony as HarmonyRule);
  const recolor = new Map(members.slice(1).map((s, i) => [s.id, colors[(i + 1) % colors.length]]));
  return {
    ...doc,
    swatches: doc.swatches.map((s) =>
      recolor.has(s.id) ? { ...s, color: recolor.get(s.id) as string } : s,
    ),
  };
}
export function setGroupHarmony(
  doc: VectorDocument,
  groupId: string,
  harmony: HarmonyRule | null,
): VectorDocument {
  const next = {
    ...doc,
    colorGroups: (doc.colorGroups ?? []).map((g) =>
      g.id === groupId ? { ...g, harmony: harmony ?? undefined } : g,
    ),
  };
  return harmony ? regenerateHarmonyGroup(next, groupId) : next;
}

// --- Colour Guide ---------------------------------------------------------------
export type VariationKind = 'tints-shades' | 'warm-cool' | 'vivid-muted';
export function colourVariations(base: string, kind: VariationKind): string[][] {
  const { h, s, b } = hexToHsb(base);
  const at = (dh: number, ds: number, db: number) =>
    hsbToHex({ h: h + dh, s: clamp(s + ds, 0, 100), b: clamp(b + db, 0, 100) });
  if (kind === 'tints-shades')
    return [0.25, 0.5, 0.75, 1].map((t) => [tintHex(base, t * 100), at(0, 0, -(1 - t) * 60)]);
  if (kind === 'warm-cool')
    return [-30, -15, 0, 15, 30].map((dh) => [at(dh, 0, 0), at(-dh, -10, 10)]);
  return [-40, -20, 0, 20, 40].map((ds) => [at(0, ds, 0), at(0, ds, ds > 0 ? -10 : 15)]);
}
const labDistance = (a: string, b: string) => {
  const la = hexToLab(a);
  const lb = hexToLab(b);
  return Math.hypot(la.l - lb.l, la.a - lb.a, la.b - lb.b);
};
/** Limit guide colours to the nearest swatch in the library. */
export function limitToSwatches(colors: string[], swatches: Swatch[]): string[] {
  const solids = swatches.filter((s) => s.kind === 'process' || s.kind === 'spot');
  if (solids.length === 0) return colors;
  return colors.map((color) => {
    let best = solids[0].color;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const swatch of solids) {
      const d = labDistance(color, swatch.color);
      if (d < bestDistance) {
        bestDistance = d;
        best = swatch.color;
      }
    }
    return best;
  });
}

// --- Recolor Artwork --------------------------------------------------------------
export interface RecolorAssignOptions {
  preserveTints?: boolean | undefined;
  preserveSpotGlobal?: boolean | undefined;
}
export function recolorAssign(
  doc: VectorDocument,
  mapping: Record<string, string>,
  options: RecolorAssignOptions = {},
): VectorDocument {
  const lower = new Map(
    Object.entries(mapping).map(([k, v]) => [k.toLowerCase(), v.toLowerCase()]),
  );
  const mapColor = (color: string): string => {
    const exact = lower.get(color.toLowerCase());
    if (exact) return exact;
    if (options.preserveTints) {
      // A tint of a mapped colour maps to the same tint of its target.
      for (const [from, to] of lower) {
        for (const tint of [90, 80, 70, 60, 50, 40, 30, 20, 10]) {
          if (tintHex(from, tint).toLowerCase() === color.toLowerCase()) return tintHex(to, tint);
        }
      }
    }
    return color;
  };
  if (!options.preserveSpotGlobal) return mapDocumentColors(doc, mapColor);
  // Linked global/spot paints keep identity; their swatch recolours instead.
  const swatches = doc.swatches.map((s) =>
    s.global || s.kind === 'spot' ? { ...s, color: mapColor(s.color) } : s,
  );
  const linked = new Set(swatches.filter((s) => s.global || s.kind === 'spot').map((s) => s.id));
  const mapPaint = (paint: Paint): Paint => {
    if (paint.type === 'solid')
      return paint.swatchId && linked.has(paint.swatchId)
        ? paint
        : { ...paint, color: mapColor(paint.color), swatchId: undefined };
    if (paint.type === 'gradient')
      return {
        ...paint,
        stops: paint.stops.map((s) =>
          s.swatchId && linked.has(s.swatchId)
            ? s
            : { ...s, color: mapColor(s.color), swatchId: undefined },
        ),
      };
    if (paint.type === 'pattern')
      return {
        ...paint,
        foreground: mapColor(paint.foreground),
        background: paint.background ? mapColor(paint.background) : null,
      };
    return paint;
  };
  return {
    ...doc,
    swatches,
    nodes: mapNodePaints(doc.nodes, mapPaint),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, mapPaint),
    })),
  };
}
/** Reduce artwork to N colours (deterministic greedy Lab clustering). */
export function reduceColors(
  doc: VectorDocument,
  count: number,
  sort: 'frequency' | 'lightness' = 'frequency',
): { document: VectorDocument; mapping: Record<string, string> } {
  const colors = usedColors(doc);
  const target = clamp(Math.round(count), 1, Math.max(1, colors.length));
  if (colors.length <= target) return { document: doc, mapping: {} };
  const ordered =
    sort === 'lightness' ? [...colors].sort((a, b) => hexToLab(a).l - hexToLab(b).l) : colors;
  // Farthest-point seeding, then nearest-centre assignment.
  const centres: string[] = [ordered[0]];
  while (centres.length < target) {
    let best = ordered[0];
    let bestDistance = -1;
    for (const color of ordered) {
      const d = Math.min(...centres.map((c) => labDistance(color, c)));
      if (d > bestDistance) {
        bestDistance = d;
        best = color;
      }
    }
    centres.push(best);
  }
  const mapping: Record<string, string> = {};
  for (const color of colors) {
    let best = centres[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const centre of centres) {
      const d = labDistance(color, centre);
      if (d < bestDistance) {
        bestDistance = d;
        best = centre;
      }
    }
    if (best !== color) mapping[color] = best;
  }
  return { document: mapDocumentColors(doc, (c) => mapping[c.toLowerCase()] ?? c), mapping };
}
export function convertColors(
  doc: VectorDocument,
  target: 'grayscale' | 'spot' | 'process',
): VectorDocument {
  if (target === 'grayscale') return mapDocumentColors(doc, grayscaleHex);
  if (target === 'process') {
    return {
      ...doc,
      swatches: doc.swatches.map((s) =>
        s.kind === 'spot' && !s.registration
          ? { ...s, kind: 'process' as const, global: false }
          : s,
      ),
    };
  }
  // Spot: every used colour becomes a global spot swatch, paints link to it.
  const colors = usedColors(doc);
  const swatches = [...doc.swatches];
  const byColor = new Map<string, Swatch>();
  for (const color of colors) {
    let swatch = swatches.find((s) => s.kind === 'spot' && s.color.toLowerCase() === color);
    if (!swatch) {
      const lab = hexToLab(color);
      swatch = {
        id: newId('swatch'),
        name: `Spot ${color.toUpperCase()}`,
        color,
        kind: 'spot',
        global: true,
        colorMode: 'lab',
        values: [round2(lab.l), round2(lab.a), round2(lab.b)],
        alternate: { mode: 'lab', values: [round2(lab.l), round2(lab.a), round2(lab.b)] },
      };
      swatches.push(swatch);
    }
    byColor.set(color, swatch);
  }
  const linkPaint = (paint: Paint): Paint => {
    if (paint.type === 'solid') {
      const base = paintBaseColor(paint, doc.swatches)?.toLowerCase();
      const swatch = base ? byColor.get(base) : undefined;
      return swatch
        ? { type: 'solid', color: swatch.color, swatchId: swatch.id, tint: 100 }
        : paint;
    }
    if (paint.type === 'gradient')
      return {
        ...paint,
        stops: paint.stops.map((s) => {
          const swatch = byColor.get(s.color.toLowerCase());
          return swatch ? { ...s, color: swatch.color, swatchId: swatch.id } : s;
        }),
      };
    return paint;
  };
  return {
    ...doc,
    swatches,
    nodes: mapNodePaints(doc.nodes, linkPaint),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, linkPaint),
    })),
  };
}
const seededRandom = (seed: number) => {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};
export function randomiseColors(
  doc: VectorDocument,
  mode: 'order' | 'brightness' | 'saturation',
  seed = 1,
): VectorDocument {
  const colors = usedColors(doc);
  const random = seededRandom(seed);
  if (mode === 'order') {
    const shuffled = [...colors];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const mapping = new Map(colors.map((c, i) => [c, shuffled[i]]));
    return mapDocumentColors(doc, (c) => mapping.get(c.toLowerCase()) ?? c);
  }
  const shifts = new Map(colors.map((c) => [c, (random() - 0.5) * 60]));
  return mapDocumentColors(doc, (c) => {
    const shift = shifts.get(c.toLowerCase()) ?? 0;
    if (mode === 'saturation') return saturateHex(c, shift);
    const { h, s, b } = hexToHsb(c);
    return hsbToHex({ h, s, b: clamp(b + shift, 0, 100) });
  });
}

// --- Edit Colours ------------------------------------------------------------------
export type EditColorsOp =
  | { op: 'adjust-balance'; red: number; green: number; blue: number }
  | { op: 'blend-front-to-back' }
  | { op: 'blend-horizontal' }
  | { op: 'blend-vertical' }
  | { op: 'convert-cmyk' }
  | { op: 'convert-rgb' }
  | { op: 'convert-grayscale' }
  | { op: 'invert' }
  | { op: 'saturate'; amount: number }
  | { op: 'overprint-black'; threshold: number };

const mixHex = (a: string, b: string, t: number): string => {
  const ca = parseCssColor(a) ?? { r: 0, g: 0, b: 0, a: 1 };
  const cb = parseCssColor(b) ?? { r: 0, g: 0, b: 0, a: 1 };
  return rgbaToHex({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
    a: 1,
  });
};
function blendNodes(doc: VectorDocument, axis: 'stack' | 'x' | 'y'): VectorDocument {
  const flat: VectorNode[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') walk(node.children);
      else flat.push(node);
    }
  };
  walk(doc.nodes);
  const fills = flat
    .map((node) => ({
      node,
      color: paintBaseColor(
        node.appearance.items.find((i) => i.kind === 'fill')?.paint ?? { type: 'none' },
        doc.swatches,
      ),
    }))
    .filter((entry): entry is { node: VectorNode; color: string } => Boolean(entry.color));
  if (fills.length < 2) return doc;
  const ordered = [...fills];
  if (axis !== 'stack')
    ordered.sort((a, b) => {
      const ba = nodeBounds(a.node);
      const bb = nodeBounds(b.node);
      return axis === 'x' ? ba.x - bb.x : ba.y - bb.y;
    });
  const first = ordered[0].color;
  const last = ordered[ordered.length - 1].color;
  const recolor = new Map(
    ordered.map((entry, i) => [entry.node.id, mixHex(first, last, i / (ordered.length - 1))]),
  );
  const apply = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.kind === 'group') return { ...node, children: apply(node.children) };
      const color = recolor.get(node.id);
      if (!color) return node;
      return {
        ...node,
        appearance: {
          ...node.appearance,
          items: node.appearance.items.map((item) =>
            item.kind === 'fill' && item.paint.type === 'solid'
              ? { ...item, paint: { type: 'solid' as const, color } }
              : item,
          ),
        },
      };
    });
  return { ...doc, nodes: apply(doc.nodes) };
}
export function editColors(doc: VectorDocument, edit: EditColorsOp): VectorDocument {
  switch (edit.op) {
    case 'adjust-balance':
      return mapDocumentColors(doc, (color) => {
        const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
        return rgbaToHex({
          r: clamp(rgba.r + edit.red, 0, 255),
          g: clamp(rgba.g + edit.green, 0, 255),
          b: clamp(rgba.b + edit.blue, 0, 255),
          a: rgba.a,
        });
      });
    case 'blend-front-to-back':
      return blendNodes(doc, 'stack');
    case 'blend-horizontal':
      return blendNodes(doc, 'x');
    case 'blend-vertical':
      return blendNodes(doc, 'y');
    case 'convert-cmyk':
      return mapDocumentColors(doc, (c) => defineColor('cmyk', colorValues(c, 'cmyk')));
    case 'convert-rgb':
      return mapDocumentColors(doc, (c) => defineColor('rgb', colorValues(c, 'rgb')));
    case 'convert-grayscale':
      return mapDocumentColors(doc, grayscaleHex);
    case 'invert':
      return mapDocumentColors(doc, invertHex);
    case 'saturate':
      return mapDocumentColors(doc, (c) => saturateHex(c, edit.amount));
    case 'overprint-black': {
      const threshold = clamp(edit.threshold, 0, 100);
      const isBlack = (paint: Paint) => {
        const base = paintBaseColor(paint, doc.swatches);
        return base ? hexToCmyk(base).k >= threshold : false;
      };
      return {
        ...doc,
        nodes: mapNodePaints(
          doc.nodes,
          (paint) => paint,
          (appearance) => ({
            ...appearance,
            items: appearance.items.map((item) =>
              isBlack(item.paint) ? { ...item, overprint: true } : item,
            ),
          }),
        ),
      };
    }
  }
}
