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

export interface StlPreview {
  triangleCount: number;
  /** Isometric-projected shaded polygons in a 0 0 100 75 viewBox. */
  polygons: Array<{ points: string; shade: number }>;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  format: 'binary' | 'ascii';
}

export type Vec3 = [number, number, number];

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
