import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { originTransformOrigin } from '../../../packages/client/src/lib/motion-origin/origin-transform-origin';
import { panelMotionKeyframes } from '../../../packages/client/src/lib/motion-origin/panel-motion-keyframes';
import { rememberMotionOrigin } from '../../../packages/client/src/lib/motion-origin/remember-motion-origin';
import { takeMotionOrigin } from '../../../packages/client/src/lib/motion-origin/take-motion-origin';
import { frameTraceStats } from '../../../packages/client/src/lib/perf/frame-trace-stats';

const root = path.join(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

describe('spatial continuity origin (UX §9)', () => {
  test('dock icon below the panel pivots below it', () => {
    const origin = originTransformOrigin(
      { x: 100, y: 900, width: 40, height: 40 },
      { x: 200, y: 100, width: 800, height: 600 },
    );
    const [x, y] = origin.split(' ').map((part) => Number.parseFloat(part));
    expect(x).toBeLessThan(0);
    expect(y).toBeGreaterThan(100);
  });

  test('origin inside the target maps to its centre percentages', () => {
    expect(
      originTransformOrigin(
        { x: 450, y: 350, width: 100, height: 100 },
        { x: 200, y: 100, width: 800, height: 600 },
      ),
    ).toBe('37.50% 50.00%');
  });

  test('far origins clamp instead of flinging the surface', () => {
    const origin = originTransformOrigin(
      { x: -5000, y: 9000, width: 10, height: 10 },
      { x: 0, y: 0, width: 100, height: 100 },
    );
    expect(origin).toBe('-50.00% 150.00%');
  });

  test('remembered origin is consumed once, only by its panel, only while fresh', () => {
    const rect = { x: 1, y: 2, width: 3, height: 4 };
    rememberMotionOrigin('files', rect, 1000);
    expect(takeMotionOrigin('git', 1100)).toBeNull();
    expect(takeMotionOrigin('files', 1100)).toEqual(rect);
    expect(takeMotionOrigin('files', 1100)).toBeNull();
    rememberMotionOrigin('files', rect, 1000);
    expect(takeMotionOrigin('files', 1000 + 60_000)).toBeNull();
    rememberMotionOrigin(null, rect, 1000);
    expect(takeMotionOrigin(null, 1100)).toEqual(rect);
  });
});

describe('panel motion keyframes (UX §9)', () => {
  const target = { x: 200, y: 100, width: 800, height: 600 };
  const dock = { x: 580, y: 900, width: 40, height: 40 };

  test('fade-zoom enter grows from the enter scale at the dock pivot', () => {
    const plan = panelMotionKeyframes({
      style: 'fade-zoom',
      direction: 'enter',
      origin: dock,
      target,
      enterScale: 0.95,
      enterOffsetPx: 8,
    });
    expect(plan.keyframes[0]).toEqual({ opacity: 0, transform: 'scale(0.95)' });
    expect(plan.keyframes[1]).toEqual({ opacity: 1, transform: 'none' });
    expect(plan.transformOrigin).toContain('136.67%');
  });

  test('exit is the exact reverse of enter', () => {
    const enter = panelMotionKeyframes({
      style: 'slide',
      direction: 'enter',
      origin: dock,
      target,
      enterScale: 0.95,
      enterOffsetPx: 8,
    });
    const exit = panelMotionKeyframes({
      style: 'slide',
      direction: 'exit',
      origin: dock,
      target,
      enterScale: 0.95,
      enterOffsetPx: 8,
    });
    expect(exit.keyframes).toEqual([...enter.keyframes].reverse());
    // Origin below the panel: slide travels upward into place.
    expect(enter.keyframes[0]?.transform).toBe('translateY(8px)');
  });

  test('keyframes animate transform/opacity only', () => {
    for (const style of ['fade-zoom', 'fade', 'slide'] as const) {
      const plan = panelMotionKeyframes({
        style,
        direction: 'enter',
        origin: dock,
        target,
        enterScale: 0.95,
        enterOffsetPx: 8,
      });
      for (const frame of plan.keyframes) {
        expect(Object.keys(frame).sort()).toEqual(
          style === 'fade' ? ['opacity'] : ['opacity', 'transform'],
        );
      }
    }
  });
});

describe('frame trace stats (UX §9 verify trace)', () => {
  test('60 fps trace reports fps and full smooth share', () => {
    const stats = frameTraceStats(Array.from({ length: 60 }, () => 16.7));
    expect(stats.frames).toBe(60);
    expect(stats.fps).toBeGreaterThan(59);
    expect(stats.smoothShare).toBe(1);
    expect(stats.maxMs).toBeCloseTo(16.7);
  });

  test('janky frames lower the smooth share and raise p95/max', () => {
    const stats = frameTraceStats([16, 16, 16, 16, 100]);
    expect(stats.smoothShare).toBeCloseTo(0.8);
    expect(stats.maxMs).toBe(100);
  });

  test('empty trace is NaN, never a perfect score', () => {
    const stats = frameTraceStats([]);
    expect(stats.frames).toBe(0);
    expect(Number.isNaN(stats.fps)).toBe(true);
  });
});

describe('motion system wiring (UX §9)', () => {
  test('enter/exit/move role tokens exist and drive transient layers', () => {
    const generated = read('packages/client/src/theme-defaults.generated.css');
    for (const token of [
      '--motion-duration-enter:',
      '--motion-duration-exit:',
      '--motion-duration-move:',
      '--motion-ease-enter:',
      '--motion-ease-exit:',
      '--motion-ease-move:',
      '--drag-lift-scale:',
      '--drag-lift-shadow:',
      '--drop-invalid-color:',
      '--snap-guide-color:',
    ]) {
      expect(generated).toContain(token);
    }
    const indexCss = read('packages/client/src/index.css');
    expect(indexCss).toContain('transient-zoom-in var(--motion-duration-enter)');
    expect(indexCss).toContain('transient-zoom-out var(--motion-duration-exit)');
  });

  test('panel motion setting is schema, default, stamp and theme-stack', () => {
    expect(read('settings.yaml')).toContain('key: appearance.panelMotion');
    expect(read('packages/client/src/lib/settings-defaults.ts')).toContain(
      "'appearance.panelMotion': 'fade-zoom'",
    );
    expect(read('packages/client/src/lib/settings.ts')).toContain(
      "'appearance.panelMotion', 'panelMotion'",
    );
    expect(read('packages/client/src/lib/theme-stack/part-02.ts')).toContain(
      "'appearance.panelMotion'",
    );
  });

  test('drag feedback CSS: lift, validity, insertion, snap guides, dockview ghost', () => {
    const css = read('packages/client/src/ux-foundations.css');
    expect(css).toContain('scale: var(--drag-lift-scale)');
    expect(css).toContain('[data-drop-validity="invalid"]');
    expect(css).toContain('[data-drop-placement="before-inline"]');
    expect(css).toContain('[data-snap-guide="top"]');
    expect(css).toContain('.dv-tab-ghost-drag');
    expect(css).toContain('transition: opacity var(--motion-duration-move)');
  });

  test('latency check segments the frame trace per transition', () => {
    const latency = read('.dev/scripts/latency-check.ts');
    expect(latency).toContain("markFrame('panel-open')");
    expect(latency).toContain("markFrame('tab-switch')");
    expect(latency).toContain("markFrame('menu-open')");
    expect(latency).toContain('frameTraceStats');
  });
});
