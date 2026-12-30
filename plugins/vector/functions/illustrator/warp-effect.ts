import type { Vec, WarpStyle } from './model';

/**
 * Envelope warp mapping (parity §17): the normalised-bounds point map
 * behind the warp live effect and envelope distortion. Split out of
 * effects.ts, which re-exports warpPoint so its surface is unchanged.
 */

/**
 * Warp mapping in normalised bounds coords (u right, v down, 0..1).
 * Bend is percent; horizontal/vertical are the distortion sliders.
 */
export function warpPoint(
  u: number,
  v: number,
  style: WarpStyle,
  bend: number,
  horizontal = 0,
  vertical = 0,
): Vec {
  // Junk-tolerant: a non-finite coordinate falls back to the centre and
  // a non-finite slider to no distortion, so evaluated geometry never
  // gains NaN/Infinity points from a corrupt effect or envelope spec.
  if (![u, v, bend, horizontal, vertical].every(Number.isFinite)) {
    return warpPoint(
      Number.isFinite(u) ? u : 0.5,
      Number.isFinite(v) ? v : 0.5,
      style,
      Number.isFinite(bend) ? bend : 0,
      Number.isFinite(horizontal) ? horizontal : 0,
      Number.isFinite(vertical) ? vertical : 0,
    );
  }
  const b = (bend / 100) * 0.5;
  const cu = u - 0.5;
  const cv = v - 0.5;
  const arch = Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
  let x = u;
  let y = v;
  switch (style) {
    case 'arc':
      y = v - b * arch;
      break;
    case 'arc-lower':
      y = v - b * arch * v;
      break;
    case 'arc-upper':
      y = v - b * arch * (1 - v);
      break;
    case 'arch':
      y = v * (1 - b * arch) - b * arch * 0.5;
      break;
    case 'bulge':
      x = 0.5 + cu * (1 + b * (1 - (2 * cv) ** 2));
      y = 0.5 + cv * (1 + b * (1 - (2 * cu) ** 2));
      break;
    case 'flag':
      y = v + b * 0.6 * Math.sin(2 * Math.PI * u);
      break;
    case 'fish':
      y = 0.5 + cv * (1 + b * cu * 2);
      x = u + b * 0.3 * (1 - (2 * cv) ** 2);
      break;
    case 'fisheye': {
      const r = Math.hypot(cu, cv);
      const factor = 1 + b * Math.max(0, 1 - r * 2);
      x = 0.5 + cu * factor;
      y = 0.5 + cv * factor;
      break;
    }
    case 'inflate':
      x = 0.5 + cu * (1 + b * (1 - (2 * cv) ** 2) * 0.7);
      y = 0.5 + cv * (1 + b * (1 - (2 * cu) ** 2) * 0.7);
      break;
    case 'rise':
      y = v - b * u - b * 0.3 * arch;
      break;
    case 'shell-lower':
      x = 0.5 + cu * (1 + b * v);
      y = v - b * arch * v * 0.5;
      break;
    case 'shell-upper':
      x = 0.5 + cu * (1 + b * (1 - v));
      y = v - b * arch * (1 - v) * 0.5;
      break;
    case 'squeeze':
      x = 0.5 + cu * (1 - b * (1 - (2 * cv) ** 2));
      break;
    case 'twist': {
      const r = Math.hypot(cu, cv);
      const angle = (((bend / 100) * Math.PI) / 2) * Math.max(0, 1 - r);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      x = 0.5 + cu * cos - cv * sin;
      y = 0.5 + cu * sin + cv * cos;
      break;
    }
    case 'wave':
      y = v + b * 0.5 * Math.sin(2 * Math.PI * u);
      x = u + b * 0.2 * Math.sin(2 * Math.PI * v);
      break;
  }
  x += (horizontal / 100) * cv * 0.5;
  y += (vertical / 100) * cu * 0.5;
  return { x, y };
}
