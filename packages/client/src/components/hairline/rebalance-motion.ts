import { drawRebalance, HEADROOM, type ThreadColour } from './rebalance-draw';
import {
  ceiling,
  clamp,
  type Exchange,
  exchange,
  type Frame,
  type Transfer,
} from './rebalance-layout';
import { createSpring } from './ui-interaction-motion';

export type Grip = { from: number; count: number };

/** Owns the drawing and the pointer springs. No component updates while the hand moves within a column. */
export function rebalanceMotion(canvas: HTMLCanvasElement, values: number[]) {
  const ctx = canvas.getContext('2d');
  const view: Frame = { plan: exchange(values, []), phase: 0, max: ceiling(values) };
  let palette: ThreadColour[] = [];
  let muted = '';
  let width = 0,
    height = 0,
    visible = true,
    reduced = false;
  let raf = 0,
    last = 0,
    goal = 0,
    rate = 0;
  let holding = false;

  function paint() {
    if (!ctx || !visible || !width || !height) return;
    drawRebalance(ctx, width, height, palette, muted, view);
  }

  function follow() {
    if (holding) {
      view.hand = { x: x.get(), y: y.get(), grip: 1 };
      paint();
    }
  }
  const x = createSpring(0, { stiffness: 780, damping: 48, mass: 0.64 }, follow, 0.05);
  const y = createSpring(0, { stiffness: 540, damping: 34, mass: 0.72 }, follow, 0.05);
  const release = () => {
    holding = false;
    x.stop();
    y.stop();
  };

  function finish() {
    cancelAnimationFrame(raf);
    raf = last = 0;
    view.phase = goal;
    if (goal !== 1) {
      view.hand = undefined;
      view.plan = exchange(goal === 2 ? view.plan.after : view.plan.before, []);
      view.phase = goal = 0;
    }
    paint();
  }

  function tick(now: number) {
    const delta = (last ? Math.min(48, now - last) : 16) * rate;
    last = now;
    if (Math.abs(view.phase - goal) <= delta) return finish();
    view.phase += Math.sign(goal - view.phase) * delta;
    if (view.hand && goal === 2) {
      const t = clamp((view.phase - 1) * 1.7);
      view.hand.grip = 1 - t * t * (3 - 2 * t);
    }
    paint();
    raf = requestAnimationFrame(tick);
  }

  function run(next: number, speed: number) {
    goal = next;
    rate = speed;
    if (!visible || reduced || view.phase === goal) return finish();
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx?.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    muted = getComputedStyle(canvas).color;
    palette = Array.from(canvas.children, (el) => {
      const css = getComputedStyle(el);
      return { ink: css.color, tip: css.backgroundColor };
    });
    paint();
  }
  const size = new ResizeObserver(resize);
  const theme = new MutationObserver(resize);
  const screen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) finish();
    else paint();
  });
  size.observe(canvas);
  screen.observe(canvas);
  for (let el = canvas.parentElement; el; el = el.parentElement) {
    theme.observe(el, { attributeFilter: ['class', 'data-theme'] });
  }
  resize();

  return {
    reduced(value: boolean) {
      reduced = value;
      if (value && raf) finish();
    },
    highlight(hover?: { index: number; count: number }) {
      if (holding || raf) return;
      view.hover = hover;
      paint();
    },
    pull(current: number[], move: Transfer, px: number, py: number) {
      if (reduced) return;
      view.hover = undefined;
      view.plan = exchange(current, [move]);
      if (!holding) {
        view.phase = 0;
        x.jump(((move.from + 0.5) * width) / current.length);
        y.jump(
          height -
            ((height - HEADROOM) * (current[move.from] - move.count / 2)) /
              Math.max(view.max, ceiling(current)),
        );
        holding = true;
        follow();
        run(1, 1 / 235);
      }
      x.set(clamp(px, width));
      y.set(clamp(py, height));
    },
    cancel() {
      view.hover = undefined;
      if (!holding) return paint();
      release();
      run(0, 1 / 320);
    },
    play(plan: Exchange, undo = false) {
      const dropping = holding && !undo;
      release();
      view.hover = undefined;
      if (!dropping && view.plan !== plan) {
        view.phase = undo ? 2 : 0;
        view.hand = undefined;
      }
      view.plan = plan;
      run(undo ? 0 : 2, dropping ? 1 / 560 : 1 / 625);
    },
    dispose() {
      release();
      cancelAnimationFrame(raf);
      theme.disconnect();
      size.disconnect();
      screen.disconnect();
    },
  };
}
