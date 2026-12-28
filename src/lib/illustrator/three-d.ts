import { colorToRgba01, rgba01ToHex } from './appearance';
import {
  flattenSubpath,
  type LiveEffect,
  type Subpath,
  type ThreeDParams,
  type Vec,
} from './model';

/**
 * 3D and Materials / classic 3D evaluation (parity §17, slice 9).
 * Pure geometry: artwork subpaths become shaded polygon faces
 * (front, bevel ring, extruded sides; revolved profile quads;
 * inflated concentric shading; rotated plane) that the one evaluated
 * form feeds to the WebGPU renderer, Canvas2D, SVG/PDF export and
 * Expand Appearance. Lighting is a directional light (azimuth +
 * elevation + intensity); material roughness/metalness shape the
 * diffuse/specular response. Deterministic, no dependencies.
 */

export type ThreeDEffect = Extract<
  LiveEffect,
  { kind: '3d-extrude' | '3d-revolve' | '3d-inflate' | '3d-rotate' }
>;

export interface ThreeDFace {
  points: Vec[];
  /** 0..1 brightness multiplier for the base colour. */
  shade: number;
  role: 'front' | 'bevel' | 'side' | 'back' | 'surface';
  /** Painter depth: smaller paints first. */
  depth: number;
}

export const THREE_D_POSITION_PRESETS: Record<
  string,
  { rotationX: number; rotationY: number; rotationZ: number }
> = {
  front: { rotationX: 0, rotationY: 0, rotationZ: 0 },
  'off-axis-front': { rotationX: -18, rotationY: -26, rotationZ: 8 },
  'off-axis-left': { rotationX: 0, rotationY: 40, rotationZ: 0 },
  'off-axis-right': { rotationX: 0, rotationY: -40, rotationZ: 0 },
  'off-axis-top': { rotationX: 40, rotationY: 0, rotationZ: 0 },
  'off-axis-bottom': { rotationX: -40, rotationY: 0, rotationZ: 0 },
  isometric: { rotationX: -35.264, rotationY: -45, rotationZ: 0 },
  'isometric-left': { rotationX: -35.264, rotationY: 45, rotationZ: 0 },
  'isometric-top': { rotationX: 35.264, rotationY: -45, rotationZ: 0 },
  'isometric-bottom': { rotationX: 35.264, rotationY: 45, rotationZ: 0 },
};

export function defaultThreeDParams(): ThreeDParams {
  return {
    depth: 50,
    bevelHeight: 0,
    bevelShape: 'none',
    cap: true,
    perspective: 0,
    rotationX: -18,
    rotationY: -26,
    rotationZ: 8,
    revolveAngle: 360,
    offset: 0,
    volume: 60,
    surface: 'diffuse',
    output: 'vector',
    lightingIntensity: 100,
    lightingAngle: -45,
    lightingElevation: 45,
    materialRoughness: 40,
    materialMetalness: 0,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Normalise/clamp 3D parameters coming from any source. */
export function normalizeThreeDParams(input: Partial<ThreeDParams>): ThreeDParams {
  const d = defaultThreeDParams();
  const num = (v: number | undefined, fallback: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
  return {
    depth: num(input.depth, d.depth, 0, 2000),
    bevelHeight: num(input.bevelHeight, d.bevelHeight, 0, 500),
    bevelShape: ['none', 'round', 'angle'].includes(input.bevelShape ?? '')
      ? (input.bevelShape as ThreeDParams['bevelShape'])
      : d.bevelShape,
    cap: input.cap ?? d.cap,
    perspective: num(input.perspective, d.perspective, 0, 100),
    rotationX: num(input.rotationX, d.rotationX, -180, 180),
    rotationY: num(input.rotationY, d.rotationY, -180, 180),
    rotationZ: num(input.rotationZ, d.rotationZ, -180, 180),
    revolveAngle: num(input.revolveAngle, d.revolveAngle, 0, 360),
    offset: num(input.offset, d.offset, -2000, 2000),
    volume: num(input.volume, d.volume, 0, 100),
    surface: ['wireframe', 'no-shading', 'diffuse', 'plastic'].includes(input.surface ?? '')
      ? (input.surface as ThreeDParams['surface'])
      : d.surface,
    output: input.output === 'raster' ? 'raster' : 'vector',
    lightingIntensity: num(input.lightingIntensity, d.lightingIntensity, 0, 300),
    lightingAngle: num(input.lightingAngle, d.lightingAngle, -360, 360),
    lightingElevation: num(input.lightingElevation, d.lightingElevation, -90, 90),
    materialRoughness: num(input.materialRoughness, d.materialRoughness, 0, 100),
    materialMetalness: num(input.materialMetalness, d.materialMetalness, 0, 100),
    mapArtSymbolId: input.mapArtSymbolId,
    positionPreset: input.positionPreset,
  };
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const norm3 = (a: Vec3): Vec3 => {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
};

/** Directional light vector (pointing from the surface to the light). */
export function lightDirection(params: ThreeDParams): Vec3 {
  const az = (params.lightingAngle * Math.PI) / 180;
  const el = (params.lightingElevation * Math.PI) / 180;
  return norm3({
    x: Math.cos(el) * Math.sin(az),
    y: -Math.sin(el),
    z: Math.cos(el) * Math.cos(az),
  });
}

/**
 * Shade for a face normal: ambient floor + diffuse term scaled by
 * lighting intensity, softened by roughness; plastic/metalness add a
 * specular lift facing the viewer. Surface modes short-circuit.
 */
export function shadeForNormal(normal: Vec3, params: ThreeDParams): number {
  if (params.surface === 'no-shading' || params.surface === 'wireframe') return 1;
  const light = lightDirection(params);
  const diffuse = Math.max(0, normal.x * light.x + normal.y * light.y + normal.z * light.z);
  const intensity = params.lightingIntensity / 100;
  const rough = params.materialRoughness / 100;
  let shade = 0.28 + 0.72 * diffuse ** (1.6 - rough) * intensity;
  if (params.surface === 'plastic' || params.materialMetalness > 0) {
    const spec = Math.max(0, normal.z) ** 8;
    shade += spec * (params.surface === 'plastic' ? 0.35 : params.materialMetalness / 250);
  }
  return clamp(shade, 0.08, 1.6);
}

/** Apply a shade multiplier to a hex colour (clamped per channel). */
export function shadeColor(color: string, shade: number): string {
  const rgba = colorToRgba01(color);
  return rgba01ToHex({
    r: clamp(rgba.r * shade, 0, 1),
    g: clamp(rgba.g * shade, 0, 1),
    b: clamp(rgba.b * shade, 0, 1),
    a: 1,
  });
}

function rotatePoint(p: Vec3, params: ThreeDParams, centre: Vec): Vec3 {
  const rx = (params.rotationX * Math.PI) / 180;
  const ry = (params.rotationY * Math.PI) / 180;
  const rz = (params.rotationZ * Math.PI) / 180;
  let { x, y, z } = { x: p.x - centre.x, y: p.y - centre.y, z: p.z };
  // X then Y then Z (Illustrator classic order approximation).
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  return { x: x + centre.x, y: y + centre.y, z };
}

function project(p: Vec3, params: ThreeDParams, centre: Vec): Vec {
  const focal = 1200 - params.perspective * 8;
  const scale = focal / Math.max(80, focal - p.z);
  return {
    x: centre.x + (p.x - centre.x) * scale,
    y: centre.y + (p.y - centre.y) * scale,
  };
}

const polygonSubpaths = (subpaths: Subpath[]): Vec[][] =>
  subpaths
    .filter((sp) => sp.closed && sp.anchors.length >= 2)
    .map((sp) =>
      sp.anchors.some((a) => a.inHandle || a.outHandle)
        ? flattenSubpath(sp, 8)
        : sp.anchors.map((a) => a.point),
    )
    .filter((pts) => pts.length >= 3);

function boundsOf(polygons: Vec[][]) {
  const pts = polygons.flat();
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function faceFrom3d(
  points: Vec3[],
  params: ThreeDParams,
  centre: Vec,
  role: ThreeDFace['role'],
): ThreeDFace {
  const origin: Vec3 = { x: 0, y: 0, z: 0 };
  const normal = norm3(
    cross3(
      sub3(points[1] ?? origin, points[0] ?? origin),
      sub3(points[2] ?? origin, points[0] ?? origin),
    ),
  );
  return {
    points: points.map((p) => project(p, params, centre)),
    shade: shadeForNormal(normal, params),
    role,
    depth: points.reduce((sum, p) => sum + p.z, 0) / points.length,
  };
}

/** Extrude & Bevel: front cap, bevel ring, side walls, optional back cap. */
function extrudeFaces(polygons: Vec[][], params: ThreeDParams, centre: Vec): ThreeDFace[] {
  const faces: ThreeDFace[] = [];
  const bevel = params.bevelShape === 'none' ? 0 : params.bevelHeight;
  for (const polygon of polygons) {
    const frontZ = params.depth / 2;
    const backZ = -params.depth / 2;
    const ringZ = frontZ - bevel;
    // Bevel ring: polygon shrunk toward its centroid by bevelHeight.
    const cx = polygon.reduce((s, p) => s + p.x, 0) / polygon.length;
    const cy = polygon.reduce((s, p) => s + p.y, 0) / polygon.length;
    const shrunk = polygon.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      const inset = Math.min(bevel, len * 0.45);
      return { x: p.x - (dx / len) * inset, y: p.y - (dy / len) * inset };
    });
    const frontPts = (bevel > 0 ? shrunk : polygon).map((p) =>
      rotatePoint({ x: p.x, y: p.y, z: frontZ }, params, centre),
    );
    if (params.cap) faces.push(faceFrom3d(frontPts, params, centre, 'front'));
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      if (a === undefined || b === undefined) continue;
      if (bevel > 0) {
        const sa = shrunk[i] ?? a;
        const sb = shrunk[(i + 1) % polygon.length] ?? b;
        const steps = params.bevelShape === 'round' ? 3 : 1;
        let prevA = { x: a.x, y: a.y, z: ringZ };
        let prevB = { x: b.x, y: b.y, z: ringZ };
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const ease = params.bevelShape === 'round' ? Math.sin((t * Math.PI) / 2) : t;
          const nextA = {
            x: a.x + (sa.x - a.x) * ease,
            y: a.y + (sa.y - a.y) * ease,
            z:
              ringZ + bevel * (params.bevelShape === 'round' ? 1 - Math.cos((t * Math.PI) / 2) : t),
          };
          const nextB = { ...nextA, x: b.x + (sb.x - b.x) * ease, y: b.y + (sb.y - b.y) * ease };
          faces.push(
            faceFrom3d(
              [prevA, prevB, nextB, nextA].map((p) => rotatePoint(p, params, centre)),
              params,
              centre,
              'bevel',
            ),
          );
          prevA = nextA;
          prevB = nextB;
        }
      }
      faces.push(
        faceFrom3d(
          [
            { x: a.x, y: a.y, z: ringZ },
            { x: b.x, y: b.y, z: ringZ },
            { x: b.x, y: b.y, z: backZ },
            { x: a.x, y: a.y, z: backZ },
          ].map((p) => rotatePoint(p, params, centre)),
          params,
          centre,
          'side',
        ),
      );
    }
    if (params.cap) {
      const backPts = polygon
        .map((p) => rotatePoint({ x: p.x, y: p.y, z: backZ }, params, centre))
        .reverse();
      faces.push(faceFrom3d(backPts, params, centre, 'back'));
    }
  }
  return faces.sort((a, b) => a.depth - b.depth);
}

/** Revolve: profile (right of the axis) swept around a vertical axis. */
function revolveFaces(polygons: Vec[][], params: ThreeDParams, centre: Vec): ThreeDFace[] {
  const faces: ThreeDFace[] = [];
  const bounds = boundsOf(polygons);
  const axisX = bounds.x + params.offset;
  const sweep = (clamp(params.revolveAngle, 0, 360) * Math.PI) / 180;
  const segments = Math.max(4, Math.round((sweep / (Math.PI * 2)) * 48));
  for (const polygon of polygons) {
    // Profile: outline points with radius >= 0 from the axis, in order.
    const profile = polygon.map((p) => ({ r: Math.max(0, p.x - axisX), y: p.y }));
    for (let i = 0; i < profile.length; i++) {
      const a = profile[i];
      const b = profile[(i + 1) % profile.length];
      if (a === undefined || b === undefined) continue;
      for (let s = 0; s < segments; s++) {
        const t0 = (s / segments) * sweep;
        const t1 = ((s + 1) / segments) * sweep;
        const pt = (r: number, y: number, t: number): Vec3 =>
          rotatePoint({ x: axisX + r * Math.cos(t), y, z: r * Math.sin(t) }, params, centre);
        faces.push(
          faceFrom3d(
            [pt(a.r, a.y, t0), pt(b.r, b.y, t0), pt(b.r, b.y, t1), pt(a.r, a.y, t1)],
            params,
            centre,
            'surface',
          ),
        );
      }
    }
    if (params.cap && params.revolveAngle < 360) {
      for (const t of [0, sweep]) {
        const capPts = profile.map((p) =>
          rotatePoint(
            { x: axisX + p.r * Math.cos(t), y: p.y, z: p.r * Math.sin(t) },
            params,
            centre,
          ),
        );
        faces.push(faceFrom3d(t === 0 ? capPts : capPts.reverse(), params, centre, 'front'));
      }
    }
  }
  return faces.sort((a, b) => a.depth - b.depth);
}

/** Inflate: concentric scaled rings shaded as a puffed volume. */
function inflateFaces(polygons: Vec[][], params: ThreeDParams, centre: Vec): ThreeDFace[] {
  const faces: ThreeDFace[] = [];
  const rings = 8;
  const volume = params.volume / 100;
  for (const polygon of polygons) {
    const cx = polygon.reduce((s, p) => s + p.x, 0) / polygon.length;
    const cy = polygon.reduce((s, p) => s + p.y, 0) / polygon.length;
    let prev = polygon;
    for (let ring = 1; ring <= rings; ring++) {
      const t = ring / rings;
      const scale = 1 - t * 0.55 * volume;
      const next = polygon.map((p) => ({
        x: cx + (p.x - cx) * scale,
        y: cy + (p.y - cy) * scale,
      }));
      const zPrev = Math.sin(((ring - 1) / rings) * (Math.PI / 2)) * params.depth * volume;
      const zNext = Math.sin(t * (Math.PI / 2)) * params.depth * volume;
      for (let i = 0; i < polygon.length; i++) {
        const a = prev[i];
        const b = prev[(i + 1) % polygon.length];
        const na = next[i];
        const nb = next[(i + 1) % polygon.length];
        if (a === undefined || b === undefined || na === undefined || nb === undefined) continue;
        faces.push(
          faceFrom3d(
            [
              { x: a.x, y: a.y, z: zPrev },
              { x: b.x, y: b.y, z: zPrev },
              { x: nb.x, y: nb.y, z: zNext },
              { x: na.x, y: na.y, z: zNext },
            ].map((p) => rotatePoint(p, params, centre)),
            params,
            centre,
            'surface',
          ),
        );
      }
      prev = next;
    }
    if (params.cap) {
      const capPts = prev.map((p) =>
        rotatePoint({ x: p.x, y: p.y, z: params.depth * volume }, params, centre),
      );
      faces.push(faceFrom3d(capPts, params, centre, 'front'));
    }
  }
  return faces.sort((a, b) => a.depth - b.depth);
}

/** Rotate: the flat artwork turned in space, shaded by its plane normal. */
function rotateFaces(polygons: Vec[][], params: ThreeDParams, centre: Vec): ThreeDFace[] {
  return polygons.map((polygon) =>
    faceFrom3d(
      polygon.map((p) => rotatePoint({ x: p.x, y: p.y, z: 0 }, params, centre)),
      params,
      centre,
      'front',
    ),
  );
}

/** Evaluate one 3D effect over closed subpaths into shaded faces. */
export function evaluateThreeD(subpaths: Subpath[], effect: ThreeDEffect): ThreeDFace[] {
  const polygons = polygonSubpaths(subpaths);
  if (polygons.length === 0) return [];
  const params = normalizeThreeDParams(effect);
  const bounds = boundsOf(polygons);
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  switch (effect.kind) {
    case '3d-extrude':
      return extrudeFaces(polygons, params, centre);
    case '3d-revolve':
      return revolveFaces(polygons, params, centre);
    case '3d-inflate':
      return inflateFaces(polygons, params, centre);
    case '3d-rotate':
      return rotateFaces(polygons, params, centre);
  }
}

/** Front-face bounds of evaluated faces (map-art placement target). */
export function threeDFrontBounds(faces: ThreeDFace[]) {
  const front = faces.filter((f) => f.role === 'front');
  const pts = (front.length ? front : faces).flatMap((f) => f.points);
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
