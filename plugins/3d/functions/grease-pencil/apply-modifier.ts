import type {
  BlenderGreasePencil,
  BlenderGreasePencilModifier,
  BlenderGreasePencilPoint,
  BlenderGreasePencilStroke,
  BlenderSceneDocument,
  Vec3,
} from '../scene-types';
import { centroid } from './centroid';
import { clamp } from './clamp';
import { clone } from './clone';
import { finite } from './finite';
import { lineArtStrokes } from './line-art-strokes';
import { mapPoints } from './map-points';
import { noise } from './noise';
import { uid } from './uid';

export function applyModifier(
  strokes: BlenderGreasePencilStroke[],
  modifier: BlenderGreasePencilModifier,
  frame: number,
  document: BlenderSceneDocument,
  gp: BlenderGreasePencil,
): BlenderGreasePencilStroke[] {
  const p = (index: number, fallback: number) => finite(modifier.params[index], fallback);
  switch (modifier.type) {
    case 'array': {
      const count = clamp(Math.round(p(0, 2)), 1, 64);
      const offset: Vec3 = [p(1, 0.5), p(2, 0), p(3, 0)];
      const out: BlenderGreasePencilStroke[] = [];
      for (let copyIndex = 0; copyIndex < count; copyIndex += 1) {
        out.push(
          ...mapPoints(strokes, (entry) => {
            entry.position = entry.position.map(
              (value, axis) => value + (offset[axis] as number) * copyIndex,
            ) as Vec3;
          }),
        );
      }
      return out;
    }
    case 'build': {
      const start = p(0, 1);
      const end = Math.max(start + 1, p(1, 25));
      const factor = clamp((frame - start) / (end - start), 0, 1);
      return strokes.map((stroke) => {
        const copy = clone(stroke);
        copy.points = copy.points.slice(0, Math.max(1, Math.ceil(copy.points.length * factor)));
        return copy;
      });
    }
    case 'colour':
    case 'tint': {
      const mix = clamp(p(3, 0.5), 0, 1);
      return mapPoints(strokes, (entry) => {
        entry.color = [
          entry.color[0] + (clamp(p(0, 1), 0, 1) - entry.color[0]) * mix,
          entry.color[1] + (clamp(p(1, 0), 0, 1) - entry.color[1]) * mix,
          entry.color[2] + (clamp(p(2, 0), 0, 1) - entry.color[2]) * mix,
          entry.color[3],
        ];
      });
    }
    case 'dash': {
      const dashLength = Math.max(1, Math.round(p(0, 2)));
      const gapLength = Math.max(1, Math.round(p(1, 1)));
      const out: BlenderGreasePencilStroke[] = [];
      for (const stroke of strokes) {
        let index = 0;
        while (index < stroke.points.length) {
          const segment = clone(stroke);
          segment.id = uid('gp-stroke');
          segment.cyclic = false;
          segment.points = clone(stroke.points.slice(index, index + dashLength + 1));
          if (segment.points.length > 1) out.push(segment);
          index += dashLength + gapLength;
        }
      }
      return out;
    }
    case 'envelope':
    case 'lattice':
    case 'outline': {
      const scale = p(0, modifier.type === 'outline' ? 1.1 : 1);
      const centre = centroid(strokes);
      return mapPoints(strokes, (entry) => {
        entry.position = entry.position.map(
          (value, axis) => (centre[axis] as number) + (value - (centre[axis] as number)) * scale,
        ) as Vec3;
      });
    }
    case 'hook':
    case 'offset':
      return mapPoints(strokes, (entry) => {
        entry.position = [
          entry.position[0] + p(0, 0),
          entry.position[1] + p(1, 0),
          entry.position[2] + p(2, 0),
        ];
      });
    case 'length': {
      const factor = clamp(p(0, 1), 0, 4);
      return strokes.map((stroke) => {
        const copy = clone(stroke);
        if (factor < 1)
          copy.points = copy.points.slice(0, Math.max(1, Math.ceil(copy.points.length * factor)));
        return copy;
      });
    }
    case 'lineArt':
      return [...strokes, ...lineArtStrokes(document, gp.activeMaterialId ?? '', p(0, 0))];
    case 'mirror': {
      const axis = clamp(Math.round(p(0, 0)), 0, 2);
      const mirrored = mapPoints(strokes, (entry) => {
        entry.position[axis] = -(entry.position[axis] as number);
      });
      return p(1, 1) > 0 ? [...clone(strokes), ...mirrored] : mirrored;
    }
    case 'multiply': {
      const count = clamp(Math.round(p(0, 2)), 1, 32);
      const angleStep = p(1, Math.PI / 4);
      const centre = centroid(strokes);
      const out: BlenderGreasePencilStroke[] = [];
      for (let copyIndex = 0; copyIndex < count; copyIndex += 1) {
        const angle = angleStep * copyIndex;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        out.push(
          ...mapPoints(strokes, (entry) => {
            const dx = entry.position[0] - centre[0];
            const dy = entry.position[1] - centre[1];
            entry.position = [
              centre[0] + dx * cos - dy * sin,
              centre[1] + dx * sin + dy * cos,
              entry.position[2],
            ];
          }),
        );
      }
      return out;
    }
    case 'noise': {
      const strength = p(0, 0.05);
      const seed = p(1, 1);
      return mapPoints(strokes, (entry, strokeIndex, pointIndex) => {
        entry.position = entry.position.map(
          (value, axis) => value + noise(seed + axis, strokeIndex * 1000 + pointIndex) * strength,
        ) as Vec3;
      });
    }
    case 'opacity':
      return mapPoints(strokes, (entry) => {
        entry.opacity = clamp(entry.opacity * p(0, 0.5), 0, 1);
      });
    case 'simplify': {
      const step = Math.max(1, Math.round(p(0, 2)));
      return strokes.map((stroke) => {
        const copy = clone(stroke);
        copy.points = copy.points.filter(
          (_, index) => index % step === 0 || index === copy.points.length - 1,
        );
        return copy;
      });
    }
    case 'smooth': {
      const factor = clamp(p(0, 0.5), 0, 1);
      const iterations = clamp(Math.round(p(1, 1)), 1, 16);
      let result = clone(strokes);
      for (let iteration = 0; iteration < iterations; iteration += 1) {
        result = result.map((stroke) => {
          const copy = clone(stroke);
          copy.points = stroke.points.map((entry, index) => {
            const prev = stroke.points[Math.max(0, index - 1)] as BlenderGreasePencilPoint;
            const next = stroke.points[
              Math.min(stroke.points.length - 1, index + 1)
            ] as BlenderGreasePencilPoint;
            const smoothed = clone(entry);
            smoothed.position = entry.position.map(
              (value, axis) =>
                value +
                (((prev.position[axis] as number) + (next.position[axis] as number)) / 2 - value) *
                  factor,
            ) as Vec3;
            return smoothed;
          });
          return copy;
        });
      }
      return result;
    }
    case 'subdivision': {
      const levels = clamp(Math.round(p(0, 1)), 1, 4);
      let result = clone(strokes);
      for (let level = 0; level < levels; level += 1) {
        result = result.map((stroke) => {
          const copy = clone(stroke);
          const points: BlenderGreasePencilPoint[] = [];
          stroke.points.forEach((entry, index) => {
            points.push(clone(entry));
            const next = stroke.points[index + 1];
            if (next) {
              const mid = clone(entry);
              mid.position = entry.position.map(
                (value, axis) => (value + (next.position[axis] as number)) / 2,
              ) as Vec3;
              mid.radius = (entry.radius + next.radius) / 2;
              points.push(mid);
            }
          });
          copy.points = points;
          return copy;
        });
      }
      return result;
    }
    case 'textureMapping':
      return mapPoints(strokes, (entry) => {
        entry.uv = [entry.uv[0] + p(0, 0), entry.uv[1] + p(1, 0)];
        entry.rotation += p(2, 0);
      });
    case 'thickness':
      return mapPoints(strokes, (entry) => {
        entry.radius = clamp(entry.radius * p(0, 1.5) + p(1, 0), 0.0001, 10);
      });
    case 'timeOffset':
      return strokes; // handled by frame shift in evaluation
    case 'weightAngle':
    case 'weightProximity': {
      const centre = centroid(strokes);
      const maxDistance = Math.max(0.001, p(0, 2));
      return mapPoints(strokes, (entry) => {
        const dx = entry.position[0] - centre[0];
        const dy = entry.position[1] - centre[1];
        const factor =
          modifier.type === 'weightProximity'
            ? clamp(1 - Math.hypot(dx, dy) / maxDistance, 0, 1)
            : clamp((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2), 0, 1);
        entry.weight = factor;
        entry.radius = clamp(entry.radius * (0.25 + factor), 0.0001, 10);
      });
    }
    default:
      return strokes;
  }
}
