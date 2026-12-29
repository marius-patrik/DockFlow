import { curveAt, tangents } from './chart-curve';

type Shape = 'bars' | 'line' | 'area';
export interface ParticleBand {
  xs: number[];
  upper: number[];
  lower?: number[];
  /** How far each boundary is from rest, in [0, 1]. Unchanged values stay quiet. */
  motion: number[];
  from?: Shape;
  to?: Shape;
  progress?: number;
  barWidth?: number;
  focus?: number | null;
  opacity?: number;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Stable scatter, indexed by series, column and row. No noise clock, even during a reversal.
function noise(i: number) {
  let n = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** A column of dots has three homes: a stack of short rules, the curve, or the space below it.
 * Sweep the release and capture fronts separately so one side can be legible while the other is in flight. */
export function drawBand(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  band: ParticleBand,
  ink: string,
  light: string,
  series: number,
  seriesCount: number,
) {
  const {
    xs,
    upper,
    lower,
    motion,
    from = 'area',
    to = from,
    progress = 1,
    barWidth = 0,
    focus,
    opacity = 1,
  } = band;
  const n = xs.length;
  if (!n || !width || !height) return;
  const topT = tangents(xs, upper),
    baseT = lower && tangents(xs, lower);
  const pitch = width / n;
  const span = xs[n - 1] - xs[0];
  const step = Math.max(3, width / 280);
  const highlights = new Path2D();
  const rowHeight = 4 + Math.min(2, (seriesCount - 1) * 0.75);
  const columns = barWidth ? Math.max(1, Math.round(pitch / step)) : 1;
  const slices = barWidth ? n * columns : Math.ceil(span / step);
  const salt = 137 * (series + 1);
  const barDelta = Number(to === 'bars') - Number(from === 'bars');
  const lineDelta = Number(to === 'line') - Number(from === 'line');
  const stroke = new Path2D();
  let penDown = false;

  ctx.fillStyle = ink;
  for (let j = 0; j < slices; j++) {
    const u = (j + 0.5) / slices;
    const x = xs[0] + span * u;
    const index = barWidth ? Math.floor(j / columns) : Math.round(u * (n - 1));
    const part = ((j % columns) + 0.5) / columns;
    const bx = xs[index] + (part - 0.5) * barWidth;
    const delay = 0.34 * u;
    const phase = clamp((progress - delay) / 0.66);
    const t = smooth(phase);
    const bars = Number(from === 'bars') + barDelta * t;
    const line = Number(from === 'line') + lineDelta * t;
    const lift = 4 * t * (1 - t);
    const f = u * (n - 1),
      left = Math.floor(f);
    const energy = mix(motion[left], motion[Math.min(left + 1, n - 1)], f - left);
    const flight = Math.max(lift, mix(energy, motion[index], bars));
    const locked = 1 - smooth(clamp(flight * 2.2));
    const top = curveAt(xs, upper, topT, x);
    const base = lower && baseT ? curveAt(xs, lower, baseT, x) : height;
    const y = mix(top, upper[index], bars);
    const depth = Math.max(0, base - y);
    const centre = mix(x, bx, bars);
    const falloff = focus == null ? 1 : 1 - bars * (1 - 0.38 ** ((index - focus) ** 2)) * 0.68;
    const alpha = opacity * falloff;
    const ruled = bars * locked;

    // The line knits together behind the last loose grains. Sample it on the same cubic as the pointer.
    if (locked > 0.1 && bars < 0.05 && (!lower || depth > 0.25)) {
      const edge = xs[0] + (span * j) / slices;
      const end = xs[0] + (span * (j + 1)) / slices;
      if (!penDown) stroke.moveTo(edge, curveAt(xs, upper, topT, edge));
      stroke.lineTo(end, curveAt(xs, upper, topT, end));
      penDown = true;
    } else penDown = false;

    if (ruled && j % columns === 0) {
      ctx.globalAlpha = ruled * 0.085;
      for (let row = height - 2; row >= 10; row -= 4)
        ctx.fillRect(xs[index] - barWidth / 2, row, barWidth, 2);
    }
    if (depth <= 0 && !line) continue;
    const seed = (j + salt) * 521;
    const drift = (noise(seed) - 0.5) * 12 + 10 * (0.5 - phase);
    const scatter = Math.min(38, 12 + depth * 0.24);
    const fade = clamp(depth / 5);
    const tight = (1 - line) * (1 - 0.35 * lift);

    // At rest bars line up from the baseline. Between shapes each grain follows its own shallow arc.
    if (line < 1) {
      for (let row = 0; row * rowHeight < depth; row++) {
        const id = seed + 4 * row + 1;
        const a = noise(id),
          b = noise(id + 1),
          c = noise(id + 2);
        const h = Math.min(rowHeight, depth - row * rowHeight);
        const rise = row * rowHeight + h * mix(0.06 + 0.88 * b, 0.25, ruled);
        const d = rise / depth;
        const dx = (a - 0.5) * (2.9 * (1 - ruled) + flight * scatter * 1.6);
        const px = centre + dx + flight * drift;
        const py =
          base - rise * tight - (1 - tight) * depth + flight * ((b + c - 1) * scatter - 6 * d);
        const dot = 0.8 + 0.76 * c + flight * 0.12;
        const w = mix(dot, (barWidth / columns) * 0.88, ruled);
        const size = Math.min(h, mix(dot, 1.9, ruled));
        const tone = mix(0.055 + d * d * 0.93, 0.34 + 0.61 * d, bars);
        const strength =
          alpha * fade * clamp((tone + flight * 0.24) * (0.45 + 0.8 * c)) * clamp((1 - line) * 5);
        if (strength < 0.045) continue;
        ctx.globalAlpha = strength;
        ctx.fillRect(px - w / 2, py - size / 2, w, size);
        if (c > 0.77 && strength > 0.55 && a + flight * 0.52 > 0.54) {
          highlights.rect(px - 0.58, py - 0.58, 1.16, 1.16);
        }
      }
    }

    // Extra grains along the crest carry the outline while it is loose.
    if (flight > 0 || (!bars && !line)) {
      const count = flight > 0 ? (seriesCount > 1 ? 3 : 5) : 1;
      for (let k = 0; k < count; k++) {
        const a = noise(seed - 3 * k - 1),
          b = noise(seed - 3 * k - 2);
        const dx = (a - 0.5) * (3 + 42 * flight) + drift * flight;
        const dy = (b - 0.5) * (1 + 29 * flight) - 6 * flight;
        ctx.globalAlpha =
          alpha *
          Math.max(line, fade) *
          (k ? flight : Math.max(flight, (1 - bars - line) * 0.62)) *
          (0.5 + a * 0.5);
        ctx.fillRect(centre + dx - 0.75, y + dy - 0.75, 1.5, 1.5);
        if (flight > 0.42 && a > 0.58) highlights.rect(centre + dx - 0.65, y + dy - 0.65, 1.3, 1.3);
      }
    }
  }

  ctx.globalAlpha = opacity * 0.78;
  ctx.fillStyle = light;
  ctx.fill(highlights);
  ctx.globalAlpha = opacity;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink;
  ctx.stroke(stroke);
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = light;
  ctx.stroke(stroke);
  if (n === 1 && to !== 'bars') {
    ctx.beginPath();
    ctx.arc(xs[0], upper[0], 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}
