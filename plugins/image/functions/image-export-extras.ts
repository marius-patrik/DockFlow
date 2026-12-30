/**
 * Image slice 38 (§1): export extras — pure rules.
 * Colour lookup table baking/formatting (.cube/.3dl, .look/.icc status),
 * Package/collect planning (linked assets + fonts report), and paths
 * export to Illustrator (.ai PostScript + EPS text). Server wiring
 * (adjustment stack, file writes, PDF-compatible .ai) lives in
 * packages/server/src/image-export-extras.ts.
 */

export type LutFormat = 'cube' | '3dl' | 'look' | 'icc';
export type RgbTriple = [number, number, number];

export interface ExportExtrasCase {
  id: string;
  group: string;
  title: string;
  status: 'handled' | 'partial';
  procedure: string;
}

export const EXPORT_EXTRAS_CASES: ExportExtrasCase[] = [
  {
    id: 'lut-cube',
    group: 'Colour lookup',
    title: 'Export colour lookup table .cube baked from the visible adjustment stack',
    status: 'handled',
    procedure: 'image.exportColourLookup',
  },
  {
    id: 'lut-3dl',
    group: 'Colour lookup',
    title: 'Export colour lookup table .3dl (Autodesk) from the same baked grid',
    status: 'handled',
    procedure: 'image.exportColourLookup',
  },
  {
    id: 'lut-look-icc',
    group: 'Colour lookup',
    title: '.look (SpeedGrade) and .icc LUT export status (.icc profile export is slice 29)',
    status: 'partial',
    procedure: 'image.exportExtrasCatalogue',
  },
  {
    id: 'package-assets',
    group: 'Package',
    title: 'Package / collect linked + embedded smart-object assets with a manifest',
    status: 'handled',
    procedure: 'image.packageDocument',
  },
  {
    id: 'package-fonts',
    group: 'Package',
    title: 'Fonts report: families, styles, sizes, layers using each font (no font files copied)',
    status: 'partial',
    procedure: 'image.packageDocument',
  },
  {
    id: 'paths-ai',
    group: 'Paths',
    title: 'Export work paths to Illustrator .ai (PDF-compatible) and .eps',
    status: 'handled',
    procedure: 'image.exportPaths',
  },
];

export function searchExportExtrasCases(query = ''): ExportExtrasCase[] {
  const q = query.trim().toLowerCase();
  if (!q) return EXPORT_EXTRAS_CASES;
  return EXPORT_EXTRAS_CASES.filter((c) =>
    `${c.id} ${c.group} ${c.title} ${c.procedure}`.toLowerCase().includes(q),
  );
}

export function exportExtrasSummary() {
  return {
    cases: EXPORT_EXTRAS_CASES.length,
    handled: EXPORT_EXTRAS_CASES.filter((c) => c.status === 'handled').length,
    partial: EXPORT_EXTRAS_CASES.filter((c) => c.status === 'partial').length,
  };
}

// ---------------------------------------------------------------- LUT bake

export const LUT_SIZE_MIN = 2;
export const LUT_SIZE_MAX = 64;
export const LUT_SIZE_DEFAULT = 33;

export function normalizeLutSize(size: number | undefined): number {
  if (!Number.isFinite(size)) return LUT_SIZE_DEFAULT;
  return Math.max(LUT_SIZE_MIN, Math.min(LUT_SIZE_MAX, Math.round(size as number)));
}

/**
 * Bake an N^3 RGB grid through `transform` (0..255 in, 0..255 out).
 * Order is .cube order: red varies fastest, then green, then blue.
 * Values are normalised 0..1.
 */
export function bakeLut(
  size: number,
  transform: (r: number, g: number, b: number) => RgbTriple,
): RgbTriple[] {
  const n = normalizeLutSize(size);
  const out: RgbTriple[] = [];
  const step = 255 / (n - 1);
  for (let bi = 0; bi < n; bi++)
    for (let gi = 0; gi < n; gi++)
      for (let ri = 0; ri < n; ri++) {
        const [r, g, b] = transform(ri * step, gi * step, bi * step);
        out.push([
          Math.max(0, Math.min(1, r / 255)),
          Math.max(0, Math.min(1, g / 255)),
          Math.max(0, Math.min(1, b / 255)),
        ]);
      }
  return out;
}

const fmt6 = (v: number) => v.toFixed(6);

export function formatCubeLut(title: string, size: number, grid: RgbTriple[]): string {
  const n = normalizeLutSize(size);
  const lines = [
    `# Dockflow colour lookup table`,
    `TITLE "${title.replace(/"/g, "'")}"`,
    `LUT_3D_SIZE ${n}`,
    `DOMAIN_MIN 0.0 0.0 0.0`,
    `DOMAIN_MAX 1.0 1.0 1.0`,
  ];
  for (const [r, g, b] of grid) lines.push(`${fmt6(r)} ${fmt6(g)} ${fmt6(b)}`);
  return `${lines.join('\n')}\n`;
}

/**
 * Autodesk .3dl: header line is the input shaper (mesh) values, then
 * N^3 lines of 12-bit (0..4095) integers, blue varies fastest in the
 * classic layout — we emit the same red-fastest order as the grid and
 * note it in the comment so round-trip parsers can rely on the header.
 */
export function format3dlLut(size: number, grid: RgbTriple[]): string {
  const n = normalizeLutSize(size);
  const shaper = Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * 4095)).join(' ');
  const lines = [`# Dockflow colour lookup table (.3dl, red varies fastest)`, shaper];
  for (const [r, g, b] of grid)
    lines.push(`${Math.round(r * 4095)} ${Math.round(g * 4095)} ${Math.round(b * 4095)}`);
  return `${lines.join('\n')}\n`;
}

export function lutFormatStatus(format: LutFormat): {
  format: LutFormat;
  supported: boolean;
  note: string;
} {
  switch (format) {
    case 'cube':
      return { format, supported: true, note: 'Baked from the visible adjustment stack.' };
    case '3dl':
      return { format, supported: true, note: '12-bit Autodesk layout from the same grid.' };
    case 'look':
      return {
        format,
        supported: false,
        note: 'SpeedGrade .look is a proprietary binary container; export .cube instead.',
      };
    case 'icc':
      return {
        format,
        supported: false,
        note: 'ICC profiles are exported by the colour section (slice 29), not as a LUT.',
      };
  }
}

// ---------------------------------------------------------------- package

export interface PackageLayerLike {
  id: string;
  name: string;
  kind?: string | undefined;
  visible?: boolean | undefined;
  text?:
    | {
        fontFamily: string;
        fontSize: number;
        bold?: boolean | undefined;
        italic?: boolean | undefined;
      }
    | undefined;
  placed?:
    | {
        linked: boolean;
        sourceName: string;
        sourceRef?: string | undefined;
        sourceHash?: string | undefined;
        sourceWidth: number;
        sourceHeight: number;
      }
    | undefined;
  smartSourcePngBase64?: string | undefined;
  stock?: { assetId: string; licensed: boolean } | undefined;
}

export interface PackageAsset {
  layerId: string;
  layerName: string;
  kind: 'linked' | 'embedded' | 'stock';
  sourceName: string;
  sourceRef?: string | undefined;
  sourceHash?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  /** File name inside the package Links/ folder (deduped). */
  packageName: string;
  /** True when the bytes must be copied by the server (linked file or embedded PNG). */
  collectable: boolean;
  warning?: string | undefined;
}

export interface PackageFont {
  family: string;
  styles: string[];
  sizes: number[];
  layers: string[];
}

export interface PackagePlan {
  assets: PackageAsset[];
  fonts: PackageFont[];
  warnings: string[];
}

export function sanitizePackageName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, '-').trim();
  return cleaned || 'asset';
}

function dedupeName(name: string, used: Set<string>): string {
  if (!used.has(name.toLowerCase())) {
    used.add(name.toLowerCase());
    return name;
  }
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}${ext}`;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return candidate;
    }
  }
}

/** Plan a Package/collect run from layer metadata (no file access). */
export function planPackage(layers: PackageLayerLike[]): PackagePlan {
  const assets: PackageAsset[] = [];
  const warnings: string[] = [];
  const used = new Set<string>();
  const fontMap = new Map<string, PackageFont>();

  for (const layer of layers) {
    if (layer.text?.fontFamily) {
      const family = layer.text.fontFamily;
      const entry = fontMap.get(family) ?? { family, styles: [], sizes: [], layers: [] };
      const style =
        layer.text.bold && layer.text.italic
          ? 'Bold Italic'
          : layer.text.bold
            ? 'Bold'
            : layer.text.italic
              ? 'Italic'
              : 'Regular';
      if (!entry.styles.includes(style)) entry.styles.push(style);
      if (!entry.sizes.includes(layer.text.fontSize)) entry.sizes.push(layer.text.fontSize);
      entry.layers.push(layer.name);
      fontMap.set(family, entry);
    }
    if (layer.placed) {
      const linked = layer.placed.linked;
      const hasEmbedded = Boolean(layer.smartSourcePngBase64);
      const base = sanitizePackageName(layer.placed.sourceName || layer.name);
      const packageName = dedupeName(/\.[a-z0-9]+$/i.test(base) ? base : `${base}.png`, used);
      const warning =
        linked && !layer.placed.sourceRef && !hasEmbedded
          ? `Linked source for "${layer.name}" has no file reference; only the manifest entry is collected.`
          : undefined;
      if (warning) warnings.push(warning);
      assets.push({
        layerId: layer.id,
        layerName: layer.name,
        kind: linked ? 'linked' : 'embedded',
        sourceName: layer.placed.sourceName,
        sourceRef: layer.placed.sourceRef,
        sourceHash: layer.placed.sourceHash,
        width: layer.placed.sourceWidth,
        height: layer.placed.sourceHeight,
        packageName,
        collectable: hasEmbedded || Boolean(layer.placed.sourceRef),
        warning,
      });
    } else if (layer.stock) {
      const warning = layer.stock.licensed
        ? undefined
        : `Stock asset on "${layer.name}" is unlicensed (watermarked); licence before distribution.`;
      if (warning) warnings.push(warning);
      assets.push({
        layerId: layer.id,
        layerName: layer.name,
        kind: 'stock',
        sourceName: layer.stock.assetId,
        packageName: dedupeName(`${sanitizePackageName(layer.name)}.png`, used),
        collectable: false,
        warning,
      });
    }
  }
  const fonts = [...fontMap.values()].sort((a, b) => a.family.localeCompare(b.family));
  for (const font of fonts) font.sizes.sort((a, b) => a - b);
  if (fonts.length)
    warnings.push(
      'Font files are reported, not copied (licensing); install the listed families on the target machine.',
    );
  return { assets, fonts, warnings };
}

export function packageManifestText(
  docName: string,
  plan: PackagePlan,
  collected: { packageName: string; bytes: number; status: string }[],
): string {
  const lines = [
    `Dockflow package: ${docName}`,
    `Assets: ${plan.assets.length}, fonts: ${plan.fonts.length}`,
    '',
    'Links:',
  ];
  for (const asset of plan.assets) {
    const got = collected.find((c) => c.packageName === asset.packageName);
    lines.push(
      `- ${asset.packageName} (${asset.kind}, layer "${asset.layerName}"${asset.width ? `, ${asset.width}x${asset.height}` : ''})${got ? ` — ${got.status}, ${got.bytes} bytes` : ''}`,
    );
  }
  lines.push('', 'Fonts (report only, not copied):');
  for (const font of plan.fonts)
    lines.push(
      `- ${font.family} [${font.styles.join(', ')}] sizes ${font.sizes.join(', ')} — layers: ${font.layers.join(', ')}`,
    );
  if (plan.warnings.length) {
    lines.push('', 'Warnings:');
    for (const warning of plan.warnings) lines.push(`- ${warning}`);
  }
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------- paths

export interface PathPointLike {
  x: number;
  y: number;
  inX?: number | undefined;
  inY?: number | undefined;
  outX?: number | undefined;
  outY?: number | undefined;
}
export interface WorkPathLike {
  id: string;
  name: string;
  points: PathPointLike[];
  closed: boolean;
}

const num = (v: number) => Number(v.toFixed(3)).toString();

/** SVG path data for one work path (image coordinates, y down). */
export function workPathToSvgData(path: WorkPathLike): string {
  const pts = path.points;
  if (!pts.length) return '';
  const parts = [`M ${num(pts[0]!.x)} ${num(pts[0]!.y)}`];
  const segments = path.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segments; i++) {
    const from = pts[i]!;
    const to = pts[(i + 1) % pts.length]!;
    const hasHandles =
      from.outX !== undefined ||
      from.outY !== undefined ||
      to.inX !== undefined ||
      to.inY !== undefined;
    if (hasHandles) {
      parts.push(
        `C ${num(from.outX ?? from.x)} ${num(from.outY ?? from.y)} ${num(to.inX ?? to.x)} ${num(to.inY ?? to.y)} ${num(to.x)} ${num(to.y)}`,
      );
    } else {
      parts.push(`L ${num(to.x)} ${num(to.y)}`);
    }
  }
  if (path.closed) parts.push('Z');
  return parts.join(' ');
}

/**
 * EPS (PostScript) with every work path stroked — the classic
 * Illustrator-interchange form. Coordinates are flipped to PostScript
 * y-up against the document height.
 */
export function pathsToEps(
  docName: string,
  width: number,
  height: number,
  paths: WorkPathLike[],
): string {
  const flipY = (y: number) => height - y;
  const lines = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    `%%Creator: Dockflow (paths from ${docName.replace(/[\r\n]/g, ' ')})`,
    `%%BoundingBox: 0 0 ${Math.round(width)} ${Math.round(height)}`,
    '%%EndComments',
    '0 setgray 1 setlinewidth',
  ];
  for (const path of paths) {
    const pts = path.points;
    if (!pts.length) continue;
    lines.push(`% Path: ${path.name.replace(/[\r\n]/g, ' ')}`, 'newpath');
    lines.push(`${num(pts[0]!.x)} ${num(flipY(pts[0]!.y))} moveto`);
    const segments = path.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segments; i++) {
      const from = pts[i]!;
      const to = pts[(i + 1) % pts.length]!;
      const hasHandles =
        from.outX !== undefined ||
        from.outY !== undefined ||
        to.inX !== undefined ||
        to.inY !== undefined;
      if (hasHandles) {
        lines.push(
          `${num(from.outX ?? from.x)} ${num(flipY(from.outY ?? from.y))} ${num(to.inX ?? to.x)} ${num(flipY(to.inY ?? to.y))} ${num(to.x)} ${num(flipY(to.y))} curveto`,
        );
      } else {
        lines.push(`${num(to.x)} ${num(flipY(to.y))} lineto`);
      }
    }
    if (path.closed) lines.push('closepath');
    lines.push('stroke');
  }
  lines.push('showpage', '%%EOF');
  return `${lines.join('\n')}\n`;
}
