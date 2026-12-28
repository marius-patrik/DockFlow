/** Part 3 of 3 — split from ../import.ts; entry re-exports all parts. */
import type { CadDesign, CadFeature, CadSketchEntity } from '../../cad-types';
import { defaultCadDesign } from '../../cad-types';
import type { CadImportUnit } from './part-01';
import type { CadImportedSketch, SvgMatrix } from './part-02';
import { xmlAttribute, capSketch, svgTransform, svgPoint } from './part-02';

/** SVG curves to sketch: paths flattened, y flipped to CAD orientation. */
export function parseSvg(text: string): CadImportedSketch {
  const warnings: string[] = [];
  const root = /<svg\b([^>]*)>/.exec(text)?.[1] ?? '';
  const widthRaw = xmlAttribute(root, 'width');
  const viewBox = (xmlAttribute(root, 'viewBox') ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  let declaredUnit: CadImportUnit | undefined;
  let unitScale = 1;
  const widthMatch = widthRaw ? /^([\d.]+)\s*(mm|cm|in|pt|px)?$/.exec(widthRaw.trim()) : null;
  if (widthMatch && viewBox.length === 4 && (viewBox[2] ?? 0) > 0) {
    const width = Number(widthMatch[1]);
    const unit = widthMatch[2] ?? 'px';
    const widthMm =
      unit === 'mm'
        ? width
        : unit === 'cm'
          ? width * 10
          : unit === 'in'
            ? width * 25.4
            : unit === 'pt'
              ? (width * 25.4) / 72
              : (width * 25.4) / 96;
    unitScale = widthMm / (viewBox[2] ?? 1);
    declaredUnit = 'mm';
  }
  const entities: CadSketchEntity[] = [];
  const line = (matrix: SvgMatrix, a: [number, number], b: [number, number]) => {
    const from = svgPoint(matrix, a[0], a[1]);
    const to = svgPoint(matrix, b[0], b[1]);
    entities.push({
      type: 'line',
      x1: from[0] * unitScale,
      y1: -from[1] * unitScale,
      x2: to[0] * unitScale,
      y2: -to[1] * unitScale,
    });
  };
  const polyline = (matrix: SvgMatrix, points: Array<[number, number]>, closed: boolean) => {
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (a && b) line(matrix, a, b);
    }
  };
  const flattenCubic = (
    matrix: SvgMatrix,
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    p3: [number, number],
  ): [number, number] => {
    let previous = p0;
    for (let i = 1; i <= 16; i++) {
      const t = i / 16;
      const u = 1 - t;
      const point: [number, number] = [
        u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
        u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1],
      ];
      line(matrix, previous, point);
      previous = point;
    }
    return p3;
  };
  const parsePath = (d: string, matrix: SvgMatrix) => {
    const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
    let cursor = 0;
    let command = '';
    let current: [number, number] = [0, 0];
    let start: [number, number] = [0, 0];
    let control: [number, number] | null = null;
    const next = () => Number(tokens[cursor++]);
    const hasNumber = () => cursor < tokens.length && !/^[A-Za-z]$/.test(tokens[cursor] ?? '');
    while (cursor < tokens.length) {
      if (/^[A-Za-z]$/.test(tokens[cursor] ?? '')) command = tokens[cursor++] ?? '';
      if (!command) break;
      const relative = command === command.toLowerCase();
      const upper = command.toUpperCase();
      if (upper === 'Z') {
        line(matrix, current, start);
        current = start;
        command = '';
        continue;
      }
      if (!hasNumber()) break;
      const point = (): [number, number] => {
        const x = next();
        const y = next();
        return relative ? [current[0] + x, current[1] + y] : [x, y];
      };
      if (upper === 'M') {
        current = point();
        start = current;
        command = relative ? 'l' : 'L';
      } else if (upper === 'L') {
        const target = point();
        line(matrix, current, target);
        current = target;
      } else if (upper === 'H') {
        const x = next();
        const target: [number, number] = [relative ? current[0] + x : x, current[1]];
        line(matrix, current, target);
        current = target;
      } else if (upper === 'V') {
        const y = next();
        const target: [number, number] = [current[0], relative ? current[1] + y : y];
        line(matrix, current, target);
        current = target;
      } else if (upper === 'C' || upper === 'S') {
        const first: [number, number] =
          upper === 'C'
            ? point()
            : control
              ? [2 * current[0] - control[0], 2 * current[1] - control[1]]
              : current;
        const second = point();
        const target = point();
        current = flattenCubic(matrix, current, first, second, target);
        control = second;
        continue;
      } else if (upper === 'Q' || upper === 'T') {
        const quad: [number, number] =
          upper === 'Q'
            ? point()
            : control
              ? [2 * current[0] - control[0], 2 * current[1] - control[1]]
              : current;
        const target = point();
        const first: [number, number] = [
          current[0] + (2 / 3) * (quad[0] - current[0]),
          current[1] + (2 / 3) * (quad[1] - current[1]),
        ];
        const second: [number, number] = [
          target[0] + (2 / 3) * (quad[0] - target[0]),
          target[1] + (2 / 3) * (quad[1] - target[1]),
        ];
        current = flattenCubic(matrix, current, first, second, target);
        control = quad;
        continue;
      } else if (upper === 'A') {
        const rx = next();
        const ry = next();
        next(); // x-axis rotation: flattened ellipse approximation below
        next(); // large-arc flag
        next(); // sweep flag
        const target = point();
        const centre: [number, number] = [
          (current[0] + target[0]) / 2,
          (current[1] + target[1]) / 2,
        ];
        const radius = Math.max(
          rx,
          ry,
          Math.hypot(target[0] - current[0], target[1] - current[1]) / 2,
        );
        let previous = current;
        const startAngle = Math.atan2(current[1] - centre[1], current[0] - centre[0]);
        const endAngle = Math.atan2(target[1] - centre[1], target[0] - centre[0]);
        for (let i = 1; i <= 16; i++) {
          const angle = startAngle + ((endAngle - startAngle) * i) / 16;
          const pointOnArc: [number, number] =
            i === 16
              ? target
              : [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)];
          line(matrix, previous, pointOnArc);
          previous = pointOnArc;
        }
        current = target;
        warnings.push('SVG arc flattened (endpoint approximation).');
      } else {
        break;
      }
      control = null;
    }
  };
  for (const match of text.matchAll(
    /<(path|rect|circle|ellipse|line|polyline|polygon)\b([^>]*)\/?>/g,
  )) {
    const tag = match[1] ?? '';
    const attrs = match[2] ?? '';
    const matrix = svgTransform(xmlAttribute(attrs, 'transform'));
    const attr = (name: string, fallback = 0) => Number(xmlAttribute(attrs, name) ?? fallback);
    if (tag === 'path') {
      parsePath(xmlAttribute(attrs, 'd') ?? '', matrix);
    } else if (tag === 'rect') {
      const x = attr('x');
      const y = attr('y');
      const w = attr('width');
      const h = attr('height');
      polyline(
        matrix,
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ],
        true,
      );
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = attr('cx');
      const cy = attr('cy');
      const rx = tag === 'circle' ? attr('r') : attr('rx');
      const ry = tag === 'circle' ? attr('r') : attr('ry');
      const scaleX = Math.hypot(matrix[0], matrix[1]);
      const scaleY = Math.hypot(matrix[2], matrix[3]);
      if (tag === 'circle' && Math.abs(scaleX - scaleY) < 1e-9 && Math.abs(matrix[1]) < 1e-9) {
        const centre = svgPoint(matrix, cx, cy);
        entities.push({
          type: 'circle',
          cx: centre[0] * unitScale,
          cy: -centre[1] * unitScale,
          r: rx * scaleX * unitScale,
        });
      } else {
        const points: Array<[number, number]> = [];
        for (let i = 0; i < 36; i++) {
          const t = (i / 36) * Math.PI * 2;
          points.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
        }
        polyline(matrix, points, true);
      }
    } else if (tag === 'line') {
      line(matrix, [attr('x1'), attr('y1')], [attr('x2'), attr('y2')]);
    } else {
      const points = (xmlAttribute(attrs, 'points') ?? '')
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      const pairs: Array<[number, number]> = [];
      for (let i = 0; i + 1 < points.length; i += 2)
        pairs.push([points[i] ?? 0, points[i + 1] ?? 0]);
      polyline(matrix, pairs, tag === 'polygon');
    }
  }
  return capSketch({
    layers: [{ name: 'SVG', entities }],
    ...(declaredUnit ? { declaredUnit } : {}),
    warnings: [...new Set(warnings)],
  });
}

export function scaleSketch(sketch: CadImportedSketch, scale: number): CadImportedSketch {
  if (scale === 1) return sketch;
  return {
    ...sketch,
    layers: sketch.layers.map((layer) => ({
      name: layer.name,
      entities: layer.entities.map((entity) =>
        entity.type === 'circle'
          ? {
              type: 'circle' as const,
              cx: entity.cx * scale,
              cy: entity.cy * scale,
              r: entity.r * scale,
            }
          : entity.type === 'arc'
            ? {
                type: 'arc' as const,
                x1: entity.x1 * scale,
                y1: entity.y1 * scale,
                xm: entity.xm * scale,
                ym: entity.ym * scale,
                x2: entity.x2 * scale,
                y2: entity.y2 * scale,
              }
            : {
                type: 'line' as const,
                x1: entity.x1 * scale,
                y1: entity.y1 * scale,
                x2: entity.x2 * scale,
                y2: entity.y2 * scale,
              },
      ),
    })),
  };
}

/** Stored mesh cap: binary base64 in the feature, inside the 4 MB
 * document bound. Larger files import truncated with a warning. */
export const MAX_STORED_TRIANGLES = 150_000;

export function encodeMeshForFeature(positions: number[], indices: number[]) {
  const triangles = Math.min(Math.floor(indices.length / 3), MAX_STORED_TRIANGLES);
  const positionBytes = new Uint8Array(new Float32Array(positions).buffer);
  const indexBytes = new Uint8Array(new Uint32Array(indices.slice(0, triangles * 3)).buffer);
  const encode = (bytes: Uint8Array) => {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  };
  return {
    positionsBase64: encode(positionBytes),
    indicesBase64: encode(indexBytes),
    triangles,
    truncated: triangles < Math.floor(indices.length / 3),
  };
}

export interface CadStandardPart {
  id: string;
  label: string;
  standard: string;
  sizes: string[];
  description: string;
}

/** McMaster-Carr-style catalogue: parametric, generated as editable
 * features (never a dumb solid), metric coarse thread sizes. */
export const CAD_STANDARD_PARTS: CadStandardPart[] = [
  {
    id: 'socket-head-cap-screw',
    label: 'Socket head cap screw',
    standard: 'ISO 4762 / DIN 912',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Cylindrical head with hex socket, plain shank (thread cosmetic).',
  },
  {
    id: 'hex-bolt',
    label: 'Hex head bolt',
    standard: 'ISO 4017 / DIN 933',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Hex head, plain shank (thread cosmetic).',
  },
  {
    id: 'hex-nut',
    label: 'Hex nut',
    standard: 'ISO 4032 / DIN 934',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Hex prism with through clearance hole (thread cosmetic).',
  },
  {
    id: 'flat-washer',
    label: 'Flat washer',
    standard: 'ISO 7089 / DIN 125',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Annular disc, normal series.',
  },
  {
    id: 'dowel-pin',
    label: 'Dowel pin',
    standard: 'ISO 2338 / DIN 7',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Plain cylindrical pin, chamfered ends approximated.',
  },
];

// ISO metric coarse: diameter, head diameter/height (4762), hex
// across-flats (4017/4032), nut height, washer OD/thickness, socket.
export const STANDARD_DIMENSIONS: Record<
  string,
  {
    d: number;
    headD: number;
    headH: number;
    hex: number;
    nutH: number;
    washerD: number;
    washerT: number;
    socket: number;
  }
> = {
  M3: { d: 3, headD: 5.5, headH: 3, hex: 5.5, nutH: 2.4, washerD: 7, washerT: 0.5, socket: 2.5 },
  M4: { d: 4, headD: 7, headH: 4, hex: 7, nutH: 3.2, washerD: 9, washerT: 0.8, socket: 3 },
  M5: { d: 5, headD: 8.5, headH: 5, hex: 8, nutH: 4.7, washerD: 10, washerT: 1, socket: 4 },
  M6: { d: 6, headD: 10, headH: 6, hex: 10, nutH: 5, washerD: 12, washerT: 1.6, socket: 5 },
  M8: { d: 8, headD: 13, headH: 8, hex: 13, nutH: 6.8, washerD: 16, washerT: 1.6, socket: 6 },
  M10: { d: 10, headD: 16, headH: 10, hex: 16, nutH: 8.4, washerD: 20, washerT: 2, socket: 8 },
  M12: { d: 12, headD: 18, headH: 12, hex: 18, nutH: 10.8, washerD: 24, washerT: 2.5, socket: 10 },
};

export function hexSketch(id: string, name: string, acrossFlats: number): CadFeature {
  const radius = acrossFlats / Math.sqrt(3);
  const entities: CadSketchEntity[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = ((i + 1) / 6) * Math.PI * 2;
    entities.push({
      type: 'line',
      x1: radius * Math.cos(a),
      y1: radius * Math.sin(a),
      x2: radius * Math.cos(b),
      y2: radius * Math.sin(b),
    });
  }
  return { id, kind: 'sketch', name, plane: 'XY', entities, constraints: [] };
}

/**
 * Generate a standard part as an editable feature program.
 * `lengthMm` is shank/pin length where the part has one.
 */
export function standardPartFeatures(
  partId: string,
  size: string,
  lengthMm = 20,
  idPrefix = 'std',
): { name: string; features: CadFeature[] } {
  const dims = STANDARD_DIMENSIONS[size.toUpperCase()];
  const part = CAD_STANDARD_PARTS.find((entry) => entry.id === partId);
  if (!dims || !part) throw new Error(`Unknown standard part ${partId} ${size}`);
  const length = Math.min(Math.max(lengthMm, dims.d), 500);
  const name = `${part.label} ${size.toUpperCase()}${partId.includes('screw') || partId === 'hex-bolt' || partId === 'dowel-pin' ? `×${length}` : ''} (${part.standard})`;
  const cylinder = (
    id: string,
    featureName: string,
    radius: number,
    height: number,
    centreZ: number,
    operation: 'new' | 'join' | 'cut',
  ): CadFeature => ({
    id: `${idPrefix}-${id}`,
    kind: 'primitive',
    name: featureName,
    shape: 'cylinder',
    size: [radius, height, 0],
    origin: [0, 0, centreZ],
    operation,
  });
  switch (partId) {
    case 'socket-head-cap-screw': {
      const top = length + dims.headH;
      const socketDepth = dims.headH * 0.55;
      return {
        name,
        features: [
          cylinder('shank', 'Shank', dims.d / 2, length, length / 2, 'new'),
          cylinder('head', 'Head', dims.headD / 2, dims.headH, length + dims.headH / 2, 'join'),
          hexSketch(`${idPrefix}-socket-sketch`, 'Hex socket profile', dims.socket),
          {
            id: `${idPrefix}-socket`,
            kind: 'extrude',
            name: 'Hex socket',
            sketchId: `${idPrefix}-socket-sketch`,
            // Two-sided prism spanning [top-socketDepth, top+1].
            depth: top + 1,
            extent: 'two-sided',
            depth2: -(top - socketDepth),
            operation: 'cut',
          },
        ],
      };
    }
    case 'hex-bolt':
      return {
        name,
        features: [
          cylinder('shank', 'Shank', dims.d / 2, length, length / 2, 'new'),
          hexSketch(`${idPrefix}-head-sketch`, 'Hex head profile', dims.hex),
          {
            id: `${idPrefix}-head`,
            kind: 'extrude',
            name: 'Hex head',
            sketchId: `${idPrefix}-head-sketch`,
            depth: length + dims.headH * 0.7,
            extent: 'two-sided',
            depth2: -length,
            operation: 'join',
          },
        ],
      };
    case 'hex-nut':
      return {
        name,
        features: [
          hexSketch(`${idPrefix}-nut-sketch`, 'Hex profile', dims.hex),
          {
            id: `${idPrefix}-nut`,
            kind: 'extrude',
            name: 'Hex body',
            sketchId: `${idPrefix}-nut-sketch`,
            depth: dims.nutH,
            operation: 'new',
          },
          cylinder(
            'hole',
            'Thread hole (cosmetic)',
            dims.d / 2,
            dims.nutH + 2,
            dims.nutH / 2,
            'cut',
          ),
        ],
      };
    case 'flat-washer':
      return {
        name,
        features: [
          cylinder('disc', 'Washer disc', dims.washerD / 2, dims.washerT, dims.washerT / 2, 'new'),
          cylinder(
            'hole',
            'Centre hole',
            (dims.d + 0.4) / 2,
            dims.washerT + 2,
            dims.washerT / 2,
            'cut',
          ),
        ],
      };
    case 'dowel-pin':
      return {
        name,
        features: [cylinder('pin', 'Pin', dims.d / 2, length, length / 2, 'new')],
      };
    default:
      throw new Error(`Unknown standard part ${partId}`);
  }
}

export function standardPartDesign(partId: string, size: string, lengthMm = 20): CadDesign {
  const { features } = standardPartFeatures(partId, size, lengthMm);
  return { ...defaultCadDesign(), features };
}
