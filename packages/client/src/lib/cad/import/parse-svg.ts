import type { CadSketchEntity } from '../../cad-types';
import { capSketch } from './cap-sketch';
import type { CadImportUnit } from './import-types';
import type { CadImportedSketch, SvgMatrix } from './sketch-import-types';
import { svgPoint } from './svg-point';
import { svgTransform } from './svg-transform';
import { xmlAttribute } from './xml-attribute';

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
