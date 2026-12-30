import { flattenSubpath, type Subpath, type ThreeDParams, type Vec } from './model';
import { normalizeThreeDParams } from './normalize-three-d-params';
import type { ThreeDEffect, ThreeDFace, Vec3 } from './three-d';
import { boundsOf } from './three-d-bounds-of';
import { clamp } from './three-d-clamp';
import { faceFrom3d } from './three-d-face-from3d';
import { rotatePoint } from './three-d-rotate-point';

const polygonSubpaths = (subpaths: Subpath[]): Vec[][] =>
  subpaths
    .filter((sp) => sp.closed && sp.anchors.length >= 2)
    .map((sp) =>
      sp.anchors.some((a) => a.inHandle || a.outHandle)
        ? flattenSubpath(sp, 8)
        : sp.anchors.map((a) => a.point),
    )
    .filter((pts) => pts.length >= 3);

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
