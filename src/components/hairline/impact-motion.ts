import type { ImpactData } from './impact-data';
import { drawImpact, ease, type ImpactFrame } from './impact-draw';
import { grainLayer } from './impact-grains';
import { createSpring } from './ui-interaction-motion';

export function impactMotion(
  canvas: HTMLCanvasElement,
  marker: HTMLElement,
  data: ImpactData,
  better: ImpactFrame['better'],
) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let layer: ReturnType<typeof grainLayer> | undefined;
  const view: ImpactFrame = {
    width: 0,
    height: 0,
    phase: 0,
    samples: data.count,
    speed: 0,
    focus: 0,
    cursor: 1,
    ink: '',
    accent: '',
    better,
  };
  let reduced = false,
    visible = true,
    target = 0,
    raf = 0,
    last = 0;
  let travel = 0,
    ready = false;

  function paint() {
    if (!ready || !ctx || !visible || !view.width || !layer) return;
    view.samples = zoom.get();
    view.speed = Math.min(1, Math.abs(zoom.getVelocity()) / data.count / 2);
    view.focus = focus.get();
    marker.style.transform = `translate3d(${-travel * ease(view.phase / 0.85)}px,0,0)`;
    drawImpact(ctx, layer, data, view);
  }
  const zoom = createSpring(data.count, { stiffness: 650, damping: 48 }, paint);
  const focus = createSpring(0, { stiffness: 360, damping: 36 }, paint);
  function end() {
    cancelAnimationFrame(raf);
    raf = last = 0;
    view.phase = target;
    paint();
  }
  function step(now: number) {
    const delta = (last ? Math.min(54, now - last) : 16) / 960;
    last = now;
    if (Math.abs(view.phase - target) <= delta) return end();
    view.phase += Math.sign(target - view.phase) * delta;
    paint();
    raf = requestAnimationFrame(step);
  }
  function resize() {
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight - 32;
    if (!view.width || view.height <= 0) return;
    travel = Math.max(0, (view.width - marker.offsetWidth) / 2);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round((view.height + 32) * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 16 * dpr);
    view.ink = getComputedStyle(canvas).color;
    const colours = Array.from(canvas.children, (child) => getComputedStyle(child).color);
    view.accent = colours[0];
    if (ctx) layer = grainLayer(ctx, [view.ink, ...colours]);
    paint();
  }
  const size = new ResizeObserver(resize);
  size.observe(canvas);
  size.observe(marker);
  const theme = new MutationObserver(resize);
  for (let el = canvas.parentElement; el; el = el.parentElement)
    theme.observe(el, { attributeFilter: ['class', 'data-theme'] });
  const screen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) paint();
    else end();
  });
  screen.observe(canvas);
  resize();
  return {
    position: () => ({ phase: view.phase, travel }),
    scrub(phase: number) {
      cancelAnimationFrame(raf);
      raf = last = 0;
      view.phase = phase;
      paint();
    },
    update(compare: boolean, samples: number, instant: boolean) {
      reduced = instant;
      target = Number(compare);
      if (!ready || instant || !visible) {
        ready = true;
        zoom.jump(samples);
        focus.jump(focus.getTarget());
        end();
      } else {
        zoom.set(samples);
        if (!raf && view.phase !== target) raf = requestAnimationFrame(step);
      }
    },
    inspect(n: number | null) {
      if (n !== null) view.cursor = n;
      const amount = n === null ? 0 : 1;
      if (reduced) focus.jump(amount);
      else {
        focus.set(amount);
        if (focus.get() === 1) paint();
      }
    },
    dispose() {
      visible = false;
      size.disconnect();
      theme.disconnect();
      screen.disconnect();
      cancelAnimationFrame(raf);
      zoom.stop();
      focus.stop();
    },
  };
}
