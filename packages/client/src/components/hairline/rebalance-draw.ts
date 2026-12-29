import { ceiling, clamp, type Frame } from './rebalance-layout';

export type ThreadColour = { ink: string; tip: string };
export const HEADROOM = 42;
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => p * p * (3 - 2 * p);
const tau = 2 * Math.PI;

type Point = { x: number; y: number };
type Strand = {
  a: Point;
  b: Point;
  hand?: Frame['hand'];
  width: number;
  thickness: number;
  phase: number;
  order: number;
  seed: number;
  colour: ThreadColour;
  end: ThreadColour;
};

// A row unfurls from one end. Its leading edge reaches the new column before its tail
// leaves the old one. A loose bundle converges just under the finger, then fans out again.
function strand(ctx: CanvasRenderingContext2D, s: Strand) {
  const { a, width, thickness, phase, order, seed, colour, end, hand } = s;
  const b = hand
    ? {
        x: lerp(s.b.x, hand.x, hand.grip),
        y: lerp(s.b.y, hand.y + (order - 0.5) * 14, hand.grip),
      }
    : s.b;
  const p = clamp((phase - 0.36 * order) / 1.64);
  const lead = ease(clamp(p * 2.35));
  const tail = ease(clamp((p - 0.57) / 0.43));
  const open = lead - tail;
  const direction = b.x >= a.x ? 1 : -1;
  const distance = Math.abs(b.x - a.x);
  const lift = Math.min(100, 26 + distance * 0.24);
  const crest = Math.max(32, Math.min(a.y, b.y) - lift) + order * 10;
  const centre = (a.x + b.x) / 2;
  const high = hand
    ? lerp(crest, Math.max(30, Math.min(a.y, b.y) - distance * 0.16 + order * 12), hand.grip)
    : crest;
  const bow = (order - 0.5) * Math.min(72, distance * 0.31) * direction;
  const ax = lerp(a.x, centre, 0.39) + bow,
    bx = lerp(b.x, centre, 0.39) + bow;
  const ay = (high * 8 - a.y - b.y) / 6;
  const twist = (order - 0.5) * Math.min(88, distance * 0.56) + 3 * Math.sin(seed);
  const samples = Math.ceil(lerp(1, 34 + distance / 8, open));
  const extent = width * direction * (1 - open);
  const x0 = a.x - extent / 2,
    x1 = b.x - extent / 2;
  const active = p < 0.5 ? colour : end;
  const line = new Path2D();
  let px = 0,
    py = 0;
  function at(t: number, u: number) {
    const r = 1 - t;
    const w = 3 * r * t;
    px = r * r * r * x0 + w * (r * ax + t * bx) + t * t * t * x1 + u * extent;
    py =
      r * r * r * a.y +
      w * (ay + twist * (r - t)) +
      t * t * t * b.y +
      Math.sin(t * tau - phase * 3 + order * 2) * w * Math.min(20, distance * 0.085);
  }
  for (let i = 0; i <= samples; i++) {
    at(lerp(tail, lead, i / samples), i / samples);
    if (!i) line.moveTo(px, py);
    else line.lineTo(px, py);
  }

  ctx.lineWidth = lerp(thickness, 0.9, open);
  ctx.globalAlpha = lerp(0.93, 0.6, open);
  ctx.strokeStyle = active.ink;
  if (open > 0.01) {
    const colourRamp = ctx.createLinearGradient(a.x, 0, b.x, 0);
    colourRamp.addColorStop(0, colour.ink);
    colourRamp.addColorStop(0.42, colour.tip);
    colourRamp.addColorStop(1, end.ink);
    ctx.strokeStyle = colourRamp;
  }
  ctx.stroke(line);
  if (open < 0.004) return;
  // Lights advance in path space, independent of tessellation. The dust spreads only in flight.
  const grains = Math.ceil(32 + distance * 0.3);
  ctx.fillStyle = colour.tip;
  ctx.globalAlpha = open;
  ctx.beginPath();
  ctx.arc(px, py, 1.3, 0, tau);
  ctx.fill();
  for (let k = 0; k < grains; k++) {
    const key = seed + 131 * k;
    const noise = Math.sin(key * 13.73) * 43758.5453;
    const v = noise - Math.floor(noise);
    const t = (v + p * 0.94) % 1;
    if (t < tail || t > lead) continue;
    at(t, (t - tail) / open);
    const spread = Math.sin(key * 32.81) * Math.sin(key * 1.78);
    const scatter = 1 + Math.abs(spread) * 15;
    const weight = Math.abs(Math.sin(key * 7));
    const size = 0.62 + 0.94 * weight;
    ctx.globalAlpha = open * (0.32 + weight * 0.68) * (1 - Math.abs(spread) * 0.6);
    ctx.fillRect(px + Math.sin(24 * key) * scatter, py + spread * scatter, size, size);
  }
}

export function drawRebalance(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: ThreadColour[],
  muted: string,
  frame: Frame,
) {
  const {
    plan: { before, after, moves },
    phase,
    hover,
    hand,
  } = frame;
  ctx.clearRect(0, 0, width, height);
  const n = before.length;
  const band = width / n,
    bar = Math.min(24, band * 0.61);
  const centre = (i: number) => band * (i + 0.5);
  const max = lerp(
    Math.max(frame.max, ceiling(before)),
    Math.max(frame.max, ceiling(after)),
    ease(clamp(phase - 1)),
  );
  const pitch = (height - HEADROOM) / max;
  const step = Math.max(1, Math.ceil(3.1 / pitch));
  const thickness = Math.min(2.4, step * pitch * 0.58);
  const top = (v: number) => height - v * pitch;
  const base = before.map((v, i) => Math.min(v, after[i]));
  for (const move of moves) if (move.from === move.to) base[move.from] -= move.count;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let i = 0; i < n; i++) {
    const x = centre(i) - bar / 2;
    const { ink, tip } = palette[i];
    const selected = hover?.index === i;
    const lit = selected ? before[i] - hover.count : Infinity;
    const receiving = hand && hand.grip > 0.9 && after[i] > before[i];
    ctx.fillStyle = muted;
    ctx.globalAlpha = 0.075;
    for (let row = 0; row < max; row += step) ctx.fillRect(x, top(row + step / 2) - 1, bar, 2);
    for (let row = 0; row < base[i]; row += step) {
      const h = Math.min(step, base[i] - row);
      const y = top(row + h / 2);
      const level = (row + h) / max;
      ctx.fillStyle = row >= lit ? tip : ink;
      ctx.globalAlpha = row >= lit ? 1 : 0.52 + level * 0.48;
      const size = Math.min(thickness, pitch * h);
      ctx.fillRect(x, y - size / 2, bar, size);
      ctx.globalAlpha *= 0.55;
      ctx.fillStyle = tip;
      for (let j = 0; j < 6; j++) {
        const f = Math.abs(Math.sin(94 * row + j * 9.4 + i * 24));
        ctx.fillRect(x + ((j + f) * (bar - 1)) / 6, y - size / 2, 1, size);
      }
    }
    if (receiving || selected) {
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = tip;
      const y = Math.max(4, top(receiving ? after[i] : lit));
      ctx.fillRect(x - 4, y - 0.7, bar + 8, 1.4);
    }
  }

  const leaving = before.slice(),
    arriving = base.slice();
  moves.forEach(({ from, to, count }, m) => {
    const pieces = Math.min(count, 48);
    const size = count / pieces;
    for (let i = 0; i < pieces; i++) {
      const order = pieces === 1 ? 0 : i / (pieces - 1);
      strand(ctx, {
        a: { x: centre(from), y: top(leaving[from] - (i + 0.5) * size) },
        b: { x: centre(to), y: top(arriving[to] + (i + 0.5) * size) },
        hand,
        width: bar,
        thickness,
        order,
        seed: 13 * i + 43 * m,
        colour: palette[from],
        end: palette[to],
        phase: moves.length === 1 ? phase : (phase - (m * 0.42) / moves.length) * 1.27,
      });
    }
    leaving[from] -= count;
    arriving[to] += count;
  });
  ctx.globalAlpha = 1;
}
