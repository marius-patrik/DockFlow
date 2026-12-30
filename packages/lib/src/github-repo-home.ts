/**
 * Pure helpers for GitHub repository-home completion (parity slice 18,
 * .agents/requirements/github.md §3/§10): GeoJSON + STL previews, in-file symbol
 * extraction, and code-search jump-to-line resolution. No I/O —
 * unit-tested in .dev/tests/unit/github-repo-home.test.ts. Rendering is
 * client-side SVG over these projections; all GitHub traffic stays
 * server-side through Octokit.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface GeoJsonPreview {
  featureCount: number;
  geometryTypes: string[];
  /** SVG path data in a 0 0 100 62.5 viewBox (lines + polygon outlines). */
  paths: string[];
  /** Projected point markers in the same viewBox. */
  points: Array<{ x: number; y: number }>;
  bounds: { minLon: number; minLat: number; maxLon: number; maxLat: number } | null;
  /** First feature's properties, for the readout under the map. */
  sampleProperties: Record<string, string> | null;
}

export type Position = [number, number];

function collectGeometry(
  geometry:
    | { type?: string | undefined; coordinates?: unknown; geometries?: unknown[] }
    | null
    | undefined,
  lines: Position[][],
  points: Position[],
  types: Set<string>,
): void {
  if (!geometry?.type) return;
  types.add(geometry.type);
  const coords = geometry.coordinates;
  const asPosition = (value: unknown): Position | null =>
    Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number'
      ? [value[0], value[1]]
      : null;
  const asLine = (value: unknown): Position[] =>
    Array.isArray(value)
      ? value.map(asPosition).filter((position): position is Position => position !== null)
      : [];
  switch (geometry.type) {
    case 'Point': {
      const point = asPosition(coords);
      if (point) points.push(point);
      break;
    }
    case 'MultiPoint':
      for (const point of asLine(coords)) points.push(point);
      break;
    case 'LineString':
      lines.push(asLine(coords));
      break;
    case 'MultiLineString':
    case 'Polygon':
      if (Array.isArray(coords)) for (const ring of coords) lines.push(asLine(ring));
      break;
    case 'MultiPolygon':
      if (Array.isArray(coords))
        for (const polygon of coords)
          if (Array.isArray(polygon)) for (const ring of polygon) lines.push(asLine(ring));
      break;
    case 'GeometryCollection':
      if (Array.isArray(geometry.geometries))
        for (const child of geometry.geometries)
          collectGeometry(child as never, lines, points, types);
      break;
    default:
      break;
  }
}

/** Parse GeoJSON text into a projectable preview; null when invalid. */
export function parseGeoJson(text: string): GeoJsonPreview | null {
  let parsed: {
    type?: string | undefined;
    features?: Array<{ geometry?: never; properties?: Record<string, unknown> }>;
    geometry?: never;
    properties?: Record<string, unknown>;
    coordinates?: unknown;
    geometries?: unknown[];
  };
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch (error) {
    ignoreCaughtError('parse geo json', error, 'unparseable JSON is the invalid-input outcome');
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || !parsed.type) return null;
  const lines: Position[][] = [];
  const points: Position[] = [];
  const types = new Set<string>();
  let featureCount = 0;
  let sampleProperties: Record<string, string> | null = null;
  const noteProperties = (properties: Record<string, unknown> | undefined) => {
    if (sampleProperties || !properties) return;
    const entries = Object.entries(properties)
      .filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value))
      .slice(0, 8);
    if (entries.length)
      sampleProperties = Object.fromEntries(entries.map(([key, value]) => [key, String(value)]));
  };
  if (parsed.type === 'FeatureCollection') {
    for (const feature of parsed.features ?? []) {
      featureCount += 1;
      collectGeometry(feature.geometry, lines, points, types);
      noteProperties(feature.properties);
    }
  } else if (parsed.type === 'Feature') {
    featureCount = 1;
    collectGeometry(parsed.geometry, lines, points, types);
    noteProperties(parsed.properties);
  } else {
    featureCount = 1;
    collectGeometry(parsed as never, lines, points, types);
  }
  const all: Position[] = [...points, ...lines.flat()];
  if (!all.length)
    return {
      featureCount,
      geometryTypes: [...types],
      paths: [],
      points: [],
      bounds: null,
      sampleProperties,
    };
  const lons = all.map(([lon]) => lon);
  const lats = all.map(([, lat]) => lat);
  const bounds = {
    minLon: Math.min(...lons),
    minLat: Math.min(...lats),
    maxLon: Math.max(...lons),
    maxLat: Math.max(...lats),
  };
  const spanLon = Math.max(bounds.maxLon - bounds.minLon, 1e-9);
  const spanLat = Math.max(bounds.maxLat - bounds.minLat, 1e-9);
  const project = ([lon, lat]: Position): Position => [
    2 + ((lon - bounds.minLon) / spanLon) * 96,
    60.5 - ((lat - bounds.minLat) / spanLat) * 58.5,
  ];
  const paths = lines
    .filter((line) => line.length > 1)
    .slice(0, 400)
    .map((line) =>
      line
        .slice(0, 2000)
        .map((position, index) => {
          const [x, y] = project(position);
          return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
        })
        .join(' '),
    );
  return {
    featureCount,
    geometryTypes: [...types],
    paths,
    points: points.slice(0, 1000).map((position) => {
      const [x, y] = project(position);
      return { x, y };
    }),
    bounds,
    sampleProperties,
  };
}

export interface StlPreview {
  triangleCount: number;
  /** Isometric-projected shaded polygons in a 0 0 100 75 viewBox. */
  polygons: Array<{ points: string; shade: number }>;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  format: 'binary' | 'ascii';
}

export type Vec3 = [number, number, number];

function stlTriangles(bytes: Uint8Array): { triangles: Vec3[][]; format: 'binary' | 'ascii' } {
  if (bytes.length >= 84) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    if (count > 0 && 84 + count * 50 <= bytes.length) {
      const triangles: Vec3[][] = [];
      for (let index = 0; index < Math.min(count, 20000); index += 1) {
        const base = 84 + index * 50 + 12;
        const triangle: Vec3[] = [];
        for (let vertex = 0; vertex < 3; vertex += 1) {
          const offset = base + vertex * 12;
          triangle.push([
            view.getFloat32(offset, true),
            view.getFloat32(offset + 4, true),
            view.getFloat32(offset + 8, true),
          ]);
        }
        triangles.push(triangle);
      }
      return { triangles, format: 'binary' };
    }
  }
  const text = new TextDecoder().decode(bytes);
  const vertices: Vec3[] = [];
  for (const match of text.matchAll(/vertex\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)/g)) {
    vertices.push([Number(match[1]), Number(match[2]), Number(match[3])]);
    if (vertices.length >= 60000) break;
  }
  const triangles: Vec3[][] = [];
  for (let index = 0; index + 2 < vertices.length; index += 3)
    triangles.push([vertices[index]!, vertices[index + 1]!, vertices[index + 2]!]);
  return { triangles, format: 'ascii' };
}

/** Parse STL bytes (binary or ASCII) into a shaded isometric preview. */
export function parseStl(bytes: Uint8Array): StlPreview | null {
  const { triangles, format } = stlTriangles(bytes);
  if (!triangles.length) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const triangle of triangles)
    for (const vertex of triangle)
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis] ?? 0, vertex[axis] ?? 0);
        max[axis] = Math.max(max[axis] ?? 0, vertex[axis] ?? 0);
      }
  const centre: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const scale = 34 / Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1e-9);
  // Isometric projection: x right-down, y left-down, z up.
  const project = ([x, y, z]: Vec3): [number, number, number] => {
    const dx = (x - centre[0]) * scale;
    const dy = (y - centre[1]) * scale;
    const dz = (z - centre[2]) * scale;
    return [50 + (dx - dy) * 0.866, 37.5 + (dx + dy) * 0.5 - dz, dx + dy - dz];
  };
  const light: Vec3 = [0.4, -0.5, 0.75];
  const polygons = triangles
    .map((triangle) => {
      const [a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]] = triangle;
      const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const normal: Vec3 = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const length = Math.hypot(...normal) || 1;
      const shade =
        0.35 +
        0.65 *
          Math.abs((normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2]) / length);
      const projected = triangle.map(project);
      return {
        points: projected.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
        shade: Math.round(shade * 100) / 100,
        depth: projected.reduce((sum, point) => sum + point[2], 0),
      };
    })
    .sort((a, b) => a.depth - b.depth)
    .map(({ points, shade }) => ({ points, shade }));
  return { triangleCount: triangles.length, polygons, bounds: { min, max }, format };
}

export interface FileSymbol {
  name: string;
  kind: string;
  line: number;
}

export const SYMBOL_PATTERNS: Array<{ kind: string; pattern: RegExp }> = [
  {
    kind: 'class',
    pattern: /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
  },
  { kind: 'interface', pattern: /^\s*(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'type', pattern: /^\s*(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*[=<]/ },
  { kind: 'enum', pattern: /^\s*(?:export\s+)?(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)/ },
  {
    kind: 'function',
    pattern: /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/,
  },
  {
    kind: 'function',
    pattern:
      /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/,
  },
  { kind: 'function', pattern: /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/ },
  { kind: 'class', pattern: /^\s*class\s+([A-Za-z_]\w*)\s*[:(]/ },
  { kind: 'function', pattern: /^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/ },
  { kind: 'type', pattern: /^\s*type\s+([A-Za-z_]\w*)\s+(?:struct|interface)/ },
  { kind: 'function', pattern: /^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)/ },
  { kind: 'type', pattern: /^\s*(?:pub\s+)?(?:struct|trait|enum)\s+([A-Za-z_]\w*)/ },
  {
    kind: 'function',
    pattern: /^\s*(?:public|private|protected|static|final|\s)+[\w<>[\]]+\s+([A-Za-z_]\w*)\s*\(/,
  },
];

/** Top-level-ish declarations in a file, for symbol navigation. */
export function extractSymbols(text: string, maxSymbols = 300): FileSymbol[] {
  const symbols: FileSymbol[] = [];
  const seen = new Set<string>();
  const lines = text.split('\n');
  for (let index = 0; index < lines.length && symbols.length < maxSymbols; index += 1) {
    for (const { kind, pattern } of SYMBOL_PATTERNS) {
      const match = pattern.exec(lines[index] ?? '');
      if (!match) continue;
      const key = `${match[1]}:${index + 1}`;
      if (!seen.has(key)) {
        seen.add(key);
        symbols.push({ name: match[1] ?? '', kind, line: index + 1 });
      }
      break;
    }
  }
  return symbols;
}

/**
 * 1-based line of the first match for a code-search highlight: the
 * fragment's first non-empty line verbatim when present, else the
 * first line containing every query term. Null when not found (the
 * file may have changed since indexing).
 */
export function findHighlightLine(text: string, highlight: string): number | null {
  const needle = highlight.trim();
  if (!needle) return null;
  const lines = text.split('\n');
  const fragmentLine = needle
    .split('\n')
    .find((line) => line.trim().length > 2)
    ?.trim();
  if (fragmentLine) {
    const exact = lines.findIndex((line) => line.includes(fragmentLine));
    if (exact >= 0) return exact + 1;
  }
  const terms = needle
    .replace(/["']/g, ' ')
    .split(/\s+/)
    .filter((term) => term.length > 1 && !term.includes(':'));
  if (!terms.length) return null;
  const lower = terms.map((term) => term.toLowerCase());
  const index = lines.findIndex((line) => {
    const haystack = line.toLowerCase();
    return lower.every((term) => haystack.includes(term));
  });
  return index >= 0 ? index + 1 : null;
}

/** Parse a comma/space topic list into GitHub topic names. */
export function parseTopics(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[,\s]+/)
        .map((topic) => topic.trim().toLowerCase())
        .filter((topic) => /^[a-z0-9][a-z0-9-]{0,49}$/.test(topic)),
    ),
  ].slice(0, 20);
}
