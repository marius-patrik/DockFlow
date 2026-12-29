import { centre, type Dot, ease, mix, type Scene } from './funnel-layout';
import { createSpring } from './ui-interaction-motion';

type Flight = { key: string; from: Dot; to: Dot; bend: number; delay: number };
const duration = 860;

// When a branch opens, its dots retain their keys. The other branches
// withdraw into the intake. A return trip follows the same arcs backwards.
function flights(from: Scene, to: Scene): Flight[] {
  const list: Flight[] = [];
  for (const key of new Set([...from.dots.keys(), ...to.dots.keys()])) {
    const a = from.dots.get(key),
      b = to.dots.get(key);
    const point = (a ?? b)!;
    const parked = { ...point, x: 0, y: 0.5, alpha: 0 };
    const i = list.length;
    list.push({
      key,
      from: a ?? parked,
      to: b ?? parked,
      bend: Math.sin(i * 11.71) * 0.095,
      delay: (a && b ? 0.24 * b.x : b ? 0.28 * b.x : 0.12 * a!.x) + (i % 13) * 0.006,
    });
  }
  return list;
}

// Sample the current position when someone opens another branch mid-flight.
function position({ from, to, bend, delay }: Flight, phase: number): Dot {
  const p = (phase - delay) / (1 - delay);
  const t = ease(p);
  const lift = 4 * t * (1 - t);
  const turn = ease((p - 0.21) / 0.79);
  const release = ease(p / 0.7);
  const x = mix(mix(from.x, 0.19 + bend, release), to.x, turn);
  const y = mix(from.y, to.y, t) + lift * (bend + (0.5 - from.y) * 0.43);
  return {
    x,
    y,
    radius: mix(from.radius, to.radius, t) * (1 - lift * 0.14),
    lane: t < 0.44 + bend ? from.lane : to.lane,
    alpha: mix(from.alpha, to.alpha, to.alpha ? t : release),
  };
}

export function funnelMotion(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  let width = 0,
    height = 0,
    palette: string[] = [];
  let scene: Scene = { strands: [], dots: new Map() };
  let trip: Flight[] = [];
  let frame = 0,
    started = 0,
    phase = 1,
    visible = true,
    instant = false;
  let selected = -1;
  const lights = Array.from({ length: 5 }, () =>
    createSpring(1, { stiffness: 290, damping: 33 }, paint, 0.005),
  );

  function paint() {
    if (!ctx || !visible || !width) return;
    ctx.clearRect(0, 0, width, height);
    const scale = Math.min(1.1, Math.max(0.51, Math.sqrt(width / 315)));
    const fade = ease((phase - 0.48) / 0.52);
    // The paths connect sparse groups without adding phantom observations.
    for (const s of scene.strands) {
      if (!s.breadth) continue;
      ctx.strokeStyle = palette[s.lane];
      ctx.globalAlpha = fade * lights[s.lane].get() * 0.29;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 56; i++)
        ctx.lineTo(width * (0.02 + (0.96 * i) / 56), height * centre(s, i / 56));
      ctx.stroke();
    }
    // Batch the points by hue and opacity to keep the number of canvas calls bounded.
    const paths = Array.from({ length: 20 }, () => new Path2D());
    function dot(x: number, y: number, radius: number, lane: number, alpha: number) {
      if (alpha < 0.06) return;
      const path = paths[lane * 4 + Math.min(3, Math.floor(alpha * 4))];
      const r = scale * radius;
      path.moveTo(x * width + r, y * height);
      path.arc(x * width, y * height, r, 0, Math.PI * 2);
    }
    if (phase === 1) {
      for (const p of scene.dots.values()) dot(p.x, p.y, p.radius, p.lane, p.alpha);
    } else {
      for (const flight of trip) {
        const p = position(flight, phase);
        dot(p.x, p.y, p.radius, p.lane, p.alpha);
      }
    }
    paths.forEach((path, i) => {
      const lane = Math.floor(i / 4);
      ctx.globalAlpha = Math.min(1, lights[lane].get()) * (0.15 + (i % 4) * 0.28);
      ctx.fillStyle = palette[lane];
      ctx.fill(path);
    });
    ctx.globalAlpha = 1;
  }

  function finish() {
    cancelAnimationFrame(frame);
    frame = started = 0;
    trip = [];
    phase = 1;
    paint();
  }
  function tick(now: number) {
    if (!started) started = now;
    phase = Math.min(1, (now - started) / duration);
    if (phase === 1) return finish();
    paint();
    frame = requestAnimationFrame(tick);
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    palette = Array.from(canvas.children, (el) => getComputedStyle(el).color);
    paint();
  }
  function focus(lane: number) {
    if (lane === selected) return;
    selected = lane;
    lights.forEach((s, i) => {
      const goal = lane === -1 || lane === i ? 1 : 0.18;
      if (instant) s.jump(goal);
      else s.set(goal);
    });
  }
  const size = new ResizeObserver(resize);
  const theme = new MutationObserver(resize);
  const screen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) paint();
    else finish();
  });
  size.observe(canvas);
  screen.observe(canvas);
  for (let el = canvas.parentElement; el; el = el.parentElement)
    theme.observe(el, { attributeFilter: ['class', 'data-theme'] });
  resize();
  return {
    focus,
    show(next: Scene, reduced: boolean) {
      instant = reduced;
      focus(-1);
      const animate = !instant && visible && scene.dots.size && next.dots.size;
      cancelAnimationFrame(frame);
      if (animate) {
        if (phase < 1) {
          const dots = new Map<string, Dot>();
          for (const flight of trip) {
            const point = position(flight, phase);
            if (point.alpha > 0.05) dots.set(flight.key, point);
          }
          scene = { dots, strands: [] };
        }
        trip = flights(scene, next);
      }
      scene = next;
      if (!animate) return finish();
      phase = started = 0;
      paint();
      frame = requestAnimationFrame(tick);
    },
    dispose() {
      cancelAnimationFrame(frame);
      lights.forEach((s) => s.stop());
      size.disconnect();
      theme.disconnect();
      screen.disconnect();
    },
  };
}
