import { flattenSubpath, type Subpath, type TypeOnPathEffect, type Vec } from './model';
import type { PathSample, ShapedGlyph } from './text';

function samplePath(subpaths: Subpath[]): { samples: PathSample[]; total: number } {
  const samples: PathSample[] = [];
  let total = 0;
  for (const sp of subpaths) {
    const pts = flattenSubpath(sp, 32);
    for (let i = 1; i < pts.length; i++) {
      const cur = pts[i];
      const prev = pts[i - 1];
      if (!cur || !prev) continue;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const len = Math.hypot(dx, dy);
      if (len === 0) continue;
      total += len;
      samples.push({ point: cur, tangent: { x: dx / len, y: dy / len }, length: total });
    }
  }
  return { samples, total };
}

function sampleAt(samples: PathSample[], distance: number): PathSample | null {
  if (samples.length === 0) return null;
  const lastSample = samples[samples.length - 1];
  if (!lastSample) return null;
  const clamped = Math.max(0, Math.min(distance, lastSample.length));
  const found = samples.find((s) => s.length >= clamped) ?? lastSample;
  const back = found.length - clamped;
  return {
    point: { x: found.point.x - found.tangent.x * back, y: found.point.y - found.tangent.y * back },
    tangent: found.tangent,
    length: clamped,
  };
}

/**
 * Place shaped glyphs along a path. Returns glyph subpaths in em units
 * relative to the text node origin (the storage convention), so the normal
 * renderer draws them. Effects: rainbow (rotate to tangent), skew (shear by
 * tangent), ribbon (rotate + vertical squash on curves), stair (upright,
 * stepped), gravity (upright, hanging below path).
 */
export function placeGlyphsOnPath(
  glyphs: ShapedGlyph[],
  pathSubpaths: Subpath[],
  opts: {
    origin: Vec;
    fontSize: number;
    effect?: TypeOnPathEffect | undefined;
    flip?: boolean | undefined;
    startOffset?: number | undefined;
    spacing?: number | undefined; // extra points between glyphs
    align?: 'left' | 'center' | 'right' | undefined;
  },
): { subpaths: Subpath[]; overflow: number } {
  const { samples, total } = samplePath(pathSubpaths);
  const effect = opts.effect ?? 'rainbow';
  const spacing = opts.spacing ?? 0;
  const textWidth = glyphs.reduce((sum, g) => sum + g.advance * opts.fontSize + spacing, 0);
  let cursor = opts.startOffset ?? 0;
  if (opts.align === 'center') cursor += Math.max(0, (total - textWidth) / 2);
  if (opts.align === 'right') cursor += Math.max(0, total - textWidth);
  const out: Subpath[] = [];
  let overflow = 0;
  for (const glyph of glyphs) {
    const advancePts = glyph.advance * opts.fontSize;
    const centre = cursor + advancePts / 2;
    if (centre > total) overflow++;
    const sample = sampleAt(samples, centre);
    cursor += advancePts + spacing;
    if (!sample) continue;
    const angle = Math.atan2(sample.tangent.y, sample.tangent.x) + (opts.flip ? Math.PI : 0);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const transform = (p: Vec): Vec => {
      // glyph em, y-up → points, y-down, centred on advance
      let gx = (p.x - glyph.advance / 2) * opts.fontSize;
      let gy = -p.y * opts.fontSize;
      if (effect === 'stair' || effect === 'gravity') {
        // upright glyphs; gravity hangs below the path line
        const drop = effect === 'gravity' ? opts.fontSize * 0.1 : 0;
        return {
          x: (sample.point.x + gx - opts.origin.x) / opts.fontSize,
          y: -(sample.point.y + gy + drop - opts.origin.y) / opts.fontSize,
        };
      }
      if (effect === 'skew') gx += gy * Math.tan(Math.max(-0.6, Math.min(0.6, angle)));
      if (effect === 'ribbon') gy *= Math.max(0.35, Math.abs(cos));
      const rx = gx * cos - gy * sin;
      const ry = gx * sin + gy * cos;
      const side = opts.flip ? -1 : 1;
      return {
        x: (sample.point.x + rx - opts.origin.x) / opts.fontSize,
        y: -(sample.point.y + side * ry - opts.origin.y) / opts.fontSize,
      };
    };
    for (const sp of glyph.subpaths) {
      out.push({
        closed: sp.closed,
        anchors: sp.anchors.map((a) => ({
          point: transform(a.point),
          inHandle: a.inHandle ? transform(a.inHandle) : undefined,
          outHandle: a.outHandle ? transform(a.outHandle) : undefined,
          smooth: a.smooth,
        })),
      });
    }
  }
  return { subpaths: out, overflow };
}
