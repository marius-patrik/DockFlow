/** Part 3 of 5 — split from ../drawings.ts; entry re-exports all parts. */
import type { CadDesign, CadDrawingDimension, CadDrawingView } from '../../cad-types';
import { holeCallout } from '../hole-callout';
import { holeFeatures } from '../hole-features';
import { sampleStoryboard } from '../sample-storyboard';
import { sheetMetalFlatPattern } from '../sheet-metal-flat-pattern';
import { toleranceText } from '../tolerance-text';
import type { DrawingPrimitive, Segment, Triangle, Vec2, Vec3 } from './part-01';
import {
  add,
  clipSegmentToCircle,
  clipSegmentToRect,
  dot,
  length3,
  normalize,
  project,
  projectedEdges,
  scale3,
  sub,
  viewBasis,
} from './part-01';
import type { ViewContext, ViewTransform } from './part-02';
import {
  applyBreak,
  clipPolygonToPlane,
  EDGE_LAYERS,
  segmentPrimitive,
  viewTransform,
} from './part-02';

export function renderView(
  view: CadDrawingView,
  context: ViewContext,
): { primitives: DrawingPrimitive[]; transform: ViewTransform; visible: number; hidden: number } {
  const { design, result, triangles, warnings } = context;
  const basis = viewBasis(view, context.drawing.views);
  const transform = viewTransform(view, basis, result.mass.bbox);
  const primitives: DrawingPrimitive[] = [];
  let visible = 0;
  let hidden = 0;

  if (view.kind === 'flat-pattern') {
    try {
      const pattern = sheetMetalFlatPattern(design);
      const outline = pattern.outline.map((point) => [point[0], point[1]] as Vec2);
      const centre: Vec2 = [
        outline.reduce((sum, p) => sum + p[0], 0) / outline.length,
        outline.reduce((sum, p) => sum + p[1], 0) / outline.length,
      ];
      const toSheet = (point: Vec2): Vec2 => [
        view.position[0] + (point[0] - centre[0]) * view.scale,
        view.position[1] + (point[1] - centre[1]) * view.scale,
      ];
      primitives.push({
        kind: 'polyline',
        layer: 'VISIBLE',
        points: outline.map(toSheet),
        closed: true,
        widthMm: 0.5,
      });
      for (const bend of pattern.bends) {
        primitives.push({
          kind: 'line',
          layer: 'CENTRE',
          a: toSheet(bend.line[0]),
          b: toSheet(bend.line[1]),
          dash: EDGE_LAYERS.centre.dash,
          widthMm: 0.18,
        });
        if (view.flatPattern?.bendAnnotations !== false) {
          const mid = toSheet([
            (bend.line[0][0] + bend.line[1][0]) / 2,
            (bend.line[0][1] + bend.line[1][1]) / 2,
          ]);
          primitives.push({
            kind: 'text',
            layer: 'ANNOTATION',
            at: [mid[0] + 2, mid[1] + 2],
            text: `${bend.direction.toUpperCase()} ${bend.angle.toFixed(0)}° R${bend.bendRadius.toFixed(1)}`,
            sizeMm: 3,
          });
        }
      }
      visible = pattern.outline.length;
    } catch (error) {
      warnings.push(
        `flat-pattern view ${view.id}: ${error instanceof Error ? error.message : 'unavailable'}`,
      );
    }
    return { primitives, transform, visible, hidden };
  }

  if (view.kind === 'exploded') {
    const instances = result.assembly?.instances ?? [];
    if (instances.length === 0)
      warnings.push(`exploded view ${view.id} needs an assembly; showing the design body`);
    let factor = view.exploded?.factor ?? 1.5;
    const storyboard = view.exploded?.storyboardId
      ? (design.storyboards ?? []).find((entry) => entry.id === view.exploded?.storyboardId)
      : undefined;
    if (storyboard) {
      const sample = sampleStoryboard(
        storyboard,
        view.exploded?.storyboardTimeSec ?? storyboard.durationSec,
      );
      factor = 1 + sample.explodeFactor * Math.max(0.1, factor - 1);
    }
    const centreModel = result.mass.centroid;
    for (const instance of instances) {
      const offset = view.exploded?.offsets?.[instance.instanceId] ?? [0, 0, 0];
      const shift = add(
        scale3(sub(instance.mass.centroid, centreModel), factor - 1),
        offset as Vec3,
      );
      const { min, max } = instance.mass.bbox;
      const corners: Vec3[] = [];
      for (const x of [min[0], max[0]])
        for (const y of [min[1], max[1]])
          for (const z of [min[2], max[2]]) corners.push(add([x, y, z], shift));
      const boxEdges: Array<[number, number]> = [
        [0, 1],
        [0, 2],
        [0, 4],
        [1, 3],
        [1, 5],
        [2, 3],
        [2, 6],
        [3, 7],
        [4, 5],
        [4, 6],
        [5, 7],
        [6, 7],
      ];
      for (const [a, b] of boxEdges) {
        primitives.push({
          kind: 'line',
          layer: 'VISIBLE',
          a: transform.projectToSheet(corners[a]!),
          b: transform.projectToSheet(corners[b]!),
          widthMm: 0.4,
        });
        visible++;
      }
      primitives.push({
        kind: 'text',
        layer: 'ANNOTATION',
        at: transform.projectToSheet(add(instance.mass.centroid, shift)),
        text: instance.name,
        sizeMm: 3,
        anchor: 'middle',
      });
    }
    if (instances.length > 0) return { primitives, transform, visible, hidden };
  }

  const section = view.section;
  const isSection = view.kind === 'section' || view.kind === 'broken-out-section';
  let viewTriangles = triangles;
  const sectionSegments: Segment[] = [];
  const hatchPolygons: Vec2[][] = [];
  if (isSection && section) {
    const normal = normalize(section.planeNormal ?? basis.w);
    const keepBelow = (section.keepSide ?? 'below') === 'below';
    const offsetAt = (point: Vec3): number => {
      if (section.mode === 'offset' && section.offsetSteps?.length) {
        const x = dot(point, basis.u);
        for (const step of section.offsetSteps) if (x <= step.untilXMm) return step.offsetMm;
        return section.offsetSteps[section.offsetSteps.length - 1]?.offsetMm ?? 0;
      }
      return section.offsetMm;
    };
    const clipped: Triangle[] = [];
    for (const triangle of triangles) {
      const centroid = scale3(
        add(add(triangle.points[0], triangle.points[1]), triangle.points[2]),
        1 / 3,
      );
      const offset = offsetAt(centroid);
      let polygon = clipPolygonToPlane(triangle.points, normal, offset, keepBelow);
      if (section.mode === 'half') {
        // Only the right half (projected x beyond centre) is sectioned.
        const centreX = transform.centre[0];
        const rightSide = polygon.filter((p) => dot(p, basis.u) >= centreX);
        const leftSide = triangle.points.filter((p) => dot(p, basis.u) < centreX);
        polygon = [...leftSide, ...rightSide];
      }
      if (section.mode === 'broken-out' && view.detail) {
        const detailCentre = project(view.detail.centre, basis).xy;
        const radius = view.detail.radiusMm ?? 20;
        const centroidXy = project(centroid, basis).xy;
        const inside =
          Math.hypot(centroidXy[0] - detailCentre[0], centroidXy[1] - detailCentre[1]) <= radius;
        if (!inside) polygon = triangle.points;
      }
      for (let i = 1; i + 1 < polygon.length; i++) {
        clipped.push({
          points: [polygon[0]!, polygon[i]!, polygon[i + 1]!],
          normal: triangle.normal,
        });
      }
      // Intersection of the triangle with the cutting plane.
      const distances = triangle.points.map((p) => dot(p, normal) - offset);
      const crossings: Vec3[] = [];
      for (let e = 0; e < 3; e++) {
        const a = triangle.points[e]!;
        const b = triangle.points[(e + 1) % 3]!;
        const da = distances[e] ?? 0;
        const db = distances[(e + 1) % 3] ?? 0;
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
          crossings.push(add(a, scale3(sub(b, a), da / (da - db))));
        }
      }
      if (crossings.length >= 2) {
        sectionSegments.push({
          a: project(crossings[0]!, basis).xy,
          b: project(crossings[1]!, basis).xy,
          cls: 'section',
        });
        hatchPolygons.push(
          clipPolygonToPlane(triangle.points, normal, offset, keepBelow).map(
            (p) => project(p, basis).xy,
          ),
        );
      }
    }
    viewTriangles = clipped;
  }

  if (view.style === 'shaded' || view.style === 'shaded-hidden') {
    const light = normalize([0.4, -0.6, 0.8]);
    const shaded = viewTriangles
      .map((triangle) => ({
        triangle,
        depth: triangle.points.reduce((sum, p) => sum + dot(p, basis.w), 0) / 3,
      }))
      .sort((a, b) => a.depth - b.depth)
      .slice(-10000);
    for (const { triangle } of shaded) {
      const shade = 0.55 + 0.4 * Math.abs(dot(triangle.normal, light));
      const grey = Math.round(255 * (1 - shade * 0.55));
      primitives.push({
        kind: 'polygon',
        layer: 'SHADED',
        points: triangle.points.map((p) => transform.projectToSheet(p)),
        fill: `rgb(${grey},${grey},${grey})`,
        opacity: 0.9,
      });
    }
  }

  let segments: Segment[] = projectedEdges(viewTriangles, basis, warnings).map((edge) => ({
    a: edge.a.xy,
    b: edge.b.xy,
    cls: edge.cls,
  }));
  segments.push(...sectionSegments);

  if (view.kind === 'detail' && view.detail) {
    const centre = project(view.detail.centre, basis).xy;
    if (view.detail.shape === 'circle') {
      const radius = view.detail.radiusMm ?? 20;
      segments = segments
        .map((segment) => clipSegmentToCircle(segment, centre, radius))
        .filter((s): s is Segment => s !== null);
      primitives.push({
        kind: 'circle',
        layer: 'ANNOTATION',
        centre: transform.toSheet(centre),
        radiusMm: radius * view.scale,
        dash: '6 3',
      });
    } else {
      const halfW = (view.detail.widthMm ?? 40) / 2;
      const halfH = (view.detail.heightMm ?? 40) / 2;
      segments = segments
        .map((segment) =>
          clipSegmentToRect(
            segment,
            [centre[0] - halfW, centre[1] - halfH],
            [centre[0] + halfW, centre[1] + halfH],
          ),
        )
        .filter((s): s is Segment => s !== null);
      const corner = transform.toSheet([centre[0] - halfW, centre[1] - halfH]);
      primitives.push({
        kind: 'polyline',
        layer: 'ANNOTATION',
        points: [
          corner,
          transform.toSheet([centre[0] + halfW, centre[1] - halfH]),
          transform.toSheet([centre[0] + halfW, centre[1] + halfH]),
          transform.toSheet([centre[0] - halfW, centre[1] + halfH]),
        ],
        closed: true,
        dash: '6 3',
      });
    }
    primitives.push({
      kind: 'text',
      layer: 'ANNOTATION',
      at: [view.position[0], view.position[1] - ((view.detail.radiusMm ?? 20) * view.scale + 6)],
      text: `DETAIL ${view.detail.label}  ${scaleLabel(view.scale)}`,
      sizeMm: 3.5,
      anchor: 'middle',
    });
  }

  if (view.kind === 'break') segments = applyBreak(segments, view);

  for (const segment of segments) {
    if (segment.cls === 'hidden' && view.style === 'no-hidden-lines') continue;
    if (segment.cls === 'tangent') {
      if ((view.tangentEdges ?? 'show') === 'hide') continue;
      if (view.tangentEdges === 'phantom') segment.cls = 'centre';
    }
    if (segment.cls === 'hidden') hidden++;
    else visible++;
    primitives.push(segmentPrimitive(segment, transform));
  }

  // Hatch inside sectioned material.
  if (isSection && section && (section.hatchPattern ?? 'ansi31') !== 'none') {
    const angle = ((section.hatchAngleDeg ?? 45) * Math.PI) / 180;
    const spacing = section.hatchScaleMm ?? 3;
    const direction: Vec2 = [Math.cos(angle), Math.sin(angle)];
    const normal2: Vec2 = [-direction[1], direction[0]];
    const angles = section.hatchPattern === 'cross' ? [angle, angle + Math.PI / 2] : [angle];
    for (const hatchAngle of angles) {
      const dir: Vec2 = [Math.cos(hatchAngle), Math.sin(hatchAngle)];
      const nor: Vec2 = [-dir[1], dir[0]];
      for (const polygon of hatchPolygons) {
        if (polygon.length < 3) continue;
        const offsets = polygon.map((p) => p[0] * nor[0] + p[1] * nor[1]);
        const minOffset = Math.min(...offsets);
        const maxOffset = Math.max(...offsets);
        for (
          let offset = Math.ceil(minOffset / spacing) * spacing;
          offset <= maxOffset;
          offset += spacing
        ) {
          const hits: Vec2[] = [];
          for (let e = 0; e < polygon.length; e++) {
            const a = polygon[e]!;
            const b = polygon[(e + 1) % polygon.length]!;
            const da = a[0] * nor[0] + a[1] * nor[1] - offset;
            const db = b[0] * nor[0] + b[1] * nor[1] - offset;
            if ((da <= 0 && db > 0) || (da > 0 && db <= 0)) {
              const t = da / (da - db);
              hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            }
          }
          if (hits.length >= 2) {
            primitives.push({
              kind: 'line',
              layer: 'HATCH',
              a: transform.toSheet(hits[0]!),
              b: transform.toSheet(hits[1]!),
              widthMm: 0.18,
            });
          }
        }
      }
    }
    void direction;
    void normal2;
    primitives.push({
      kind: 'text',
      layer: 'ANNOTATION',
      at: [view.position[0], view.position[1] - 42 * view.scale],
      text: `SECTION ${section.label}-${section.label}`,
      sizeMm: 3.5,
      anchor: 'middle',
    });
  }

  // Centre marks/lines + thread cosmetics from hole features.
  const bbox = result.mass.bbox;
  if (view.centreLines) {
    const centreSheet = transform.toSheet(transform.centre);
    const extent = 60 * view.scale;
    primitives.push(
      {
        kind: 'line',
        layer: 'CENTRE',
        a: [centreSheet[0] - extent, centreSheet[1]],
        b: [centreSheet[0] + extent, centreSheet[1]],
        dash: EDGE_LAYERS.centre.dash,
        widthMm: 0.18,
      },
      {
        kind: 'line',
        layer: 'CENTRE',
        a: [centreSheet[0], centreSheet[1] - extent],
        b: [centreSheet[0], centreSheet[1] + extent],
        dash: EDGE_LAYERS.centre.dash,
        widthMm: 0.18,
      },
    );
  }
  if (view.centreMarks || view.threadCosmetic) {
    for (const hole of holeFeatures(design)) {
      const top: Vec3 = [hole.position[0], hole.position[1], bbox.max[2]];
      const bottom: Vec3 = [hole.position[0], hole.position[1], bbox.min[2]];
      const topSheet = transform.projectToSheet(top);
      const facingZ = Math.abs(basis.w[2]) > 0.9;
      if (view.centreMarks) {
        if (facingZ) {
          const arm = (hole.diameter / 2 + 3) * view.scale;
          primitives.push(
            {
              kind: 'line',
              layer: 'CENTRE',
              a: [topSheet[0] - arm, topSheet[1]],
              b: [topSheet[0] + arm, topSheet[1]],
              dash: EDGE_LAYERS.centre.dash,
              widthMm: 0.18,
            },
            {
              kind: 'line',
              layer: 'CENTRE',
              a: [topSheet[0], topSheet[1] - arm],
              b: [topSheet[0], topSheet[1] + arm],
              dash: EDGE_LAYERS.centre.dash,
              widthMm: 0.18,
            },
          );
        } else {
          primitives.push({
            kind: 'line',
            layer: 'CENTRE',
            a: transform.projectToSheet([top[0], top[1], bbox.max[2] + 4]),
            b: transform.projectToSheet([bottom[0], bottom[1], bbox.min[2] - 4]),
            dash: EDGE_LAYERS.centre.dash,
            widthMm: 0.18,
          });
        }
      }
      if (view.threadCosmetic && facingZ) {
        primitives.push({
          kind: 'circle',
          layer: 'COSMETIC',
          centre: topSheet,
          radiusMm: (hole.diameter / 2) * view.scale,
          dash: '6 2',
        });
        if (hole.counterboreDiameter) {
          primitives.push({
            kind: 'circle',
            layer: 'COSMETIC',
            centre: topSheet,
            radiusMm: (hole.counterboreDiameter / 2) * view.scale,
            dash: '6 2',
          });
        }
      }
    }
  }

  if (view.sketchOverlay) {
    for (const feature of design.features) {
      if (feature.kind !== 'sketch') continue;
      for (const entity of feature.entities) {
        if (entity.type === 'line') {
          primitives.push(
            segmentPrimitive(
              {
                a: project([entity.x1, entity.y1, 0], basis).xy,
                b: project([entity.x2, entity.y2, 0], basis).xy,
                cls: 'sketch',
              },
              transform,
            ),
          );
        } else if (entity.type === 'circle') {
          const points: Vec2[] = [];
          for (let i = 0; i <= 48; i++) {
            const angle = (i / 48) * Math.PI * 2;
            points.push(
              transform.projectToSheet([
                entity.cx + entity.r * Math.cos(angle),
                entity.cy + entity.r * Math.sin(angle),
                0,
              ]),
            );
          }
          primitives.push({
            kind: 'polyline',
            layer: 'SKETCH',
            points,
            dash: '2 2',
            widthMm: 0.18,
          });
        } else {
          const points: Vec2[] = [];
          for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            const x =
              (1 - t) * (1 - t) * entity.x1 + 2 * (1 - t) * t * entity.xm + t * t * entity.x2;
            const y =
              (1 - t) * (1 - t) * entity.y1 + 2 * (1 - t) * t * entity.ym + t * t * entity.y2;
            points.push(transform.projectToSheet([x, y, 0]));
          }
          primitives.push({
            kind: 'polyline',
            layer: 'SKETCH',
            points,
            dash: '2 2',
            widthMm: 0.18,
          });
        }
      }
    }
  }

  if (view.interferenceDisplay) {
    for (const pair of result.assembly?.interference ?? []) {
      primitives.push({
        kind: 'text',
        layer: 'ANNOTATION',
        at: [view.position[0], view.position[1] + 45 * view.scale],
        text: `INTERFERENCE ${pair.a} × ${pair.b}: ${pair.volume.toFixed(1)} mm³`,
        sizeMm: 3,
        anchor: 'middle',
      });
    }
  }

  primitives.push({
    kind: 'text',
    layer: 'ANNOTATION',
    at: [view.position[0], view.position[1] - 52 * view.scale],
    text: `${view.name.toUpperCase()}  ${scaleLabel(view.scale)}`,
    sizeMm: 3,
    anchor: 'middle',
  });
  return { primitives, transform, visible, hidden };
}

export function scaleLabel(scale: number): string {
  if (scale >= 1) return `${trimNumber(scale)}:1`;
  return `1:${trimNumber(1 / scale)}`;
}

export function trimNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function dimensionValue(
  dimension: CadDrawingDimension,
  transform: ViewTransform,
  design: CadDesign,
): { value: number; text: string } {
  const precision = dimension.precision ?? 2;
  const hole = dimension.holeFeatureId
    ? holeFeatures(design).find((h) => h.id === dimension.holeFeatureId)
    : undefined;
  let value = 0;
  let prefix = dimension.prefix ?? '';
  const points = dimension.points.map((point) => project(point, transform.basis).xy);
  switch (dimension.kind) {
    case 'linear-horizontal':
      value = Math.abs((points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0));
      break;
    case 'linear-vertical':
      value = Math.abs((points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0));
      break;
    case 'ordinate':
      value = Math.abs(points[1]?.[0] ?? 0);
      break;
    case 'diameter':
      value = hole
        ? hole.diameter
        : 2 *
          Math.hypot(
            (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
            (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
          );
      prefix = `⌀${prefix}`;
      break;
    case 'radius':
      value = hole
        ? hole.diameter / 2
        : Math.hypot(
            (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
            (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
          );
      prefix = `R${prefix}`;
      break;
    case 'angle': {
      const [a = [0, 0, 0], vertex = [0, 0, 0], b = [0, 0, 0]] = dimension.points;
      const va = sub(a, vertex);
      const vb = sub(b, vertex);
      value =
        (Math.acos(Math.min(1, Math.max(-1, dot(normalize(va), normalize(vb))))) * 180) / Math.PI;
      break;
    }
    case 'arc-length': {
      const [centre = [0, 0, 0], start = [0, 0, 0], end = [0, 0, 0]] = dimension.points;
      const radius = length3(sub(start, centre));
      const angle = Math.acos(
        Math.min(1, Math.max(-1, dot(normalize(sub(start, centre)), normalize(sub(end, centre))))),
      );
      value = radius * angle;
      prefix = `⌒${prefix}`;
      break;
    }
    default:
      value =
        points.length >= 2
          ? Math.hypot(
              (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
              (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
            )
          : 0;
  }
  const suffix = dimension.kind === 'angle' ? '°' : (dimension.suffix ?? '');
  const measured = `${prefix}${value.toFixed(precision)}${suffix}${toleranceText(dimension, value)}`;
  const text = dimension.overrideValue
    ? `${dimension.overrideValue} (override, measured ${measured})`
    : hole && (dimension.kind === 'diameter' || dimension.kind === 'radius')
      ? `${measured} ${holeCallout(hole)}`
      : measured;
  return { value, text };
}

export function arrow(at: Vec2, direction: Vec2, layer = 'DIMENSION'): DrawingPrimitive {
  const len = Math.hypot(direction[0], direction[1]) || 1;
  const d: Vec2 = [direction[0] / len, direction[1] / len];
  const perpendicular: Vec2 = [-d[1], d[0]];
  const size = 3;
  return {
    kind: 'polygon',
    layer,
    points: [
      at,
      [
        at[0] - d[0] * size + perpendicular[0] * size * 0.3,
        at[1] - d[1] * size + perpendicular[1] * size * 0.3,
      ],
      [
        at[0] - d[0] * size - perpendicular[0] * size * 0.3,
        at[1] - d[1] * size - perpendicular[1] * size * 0.3,
      ],
    ],
    fill: 'black',
  };
}
