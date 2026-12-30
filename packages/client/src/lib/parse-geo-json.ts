import type { GeoJsonPreview, Position } from '@dockflow/lib/github-repo-home';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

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
