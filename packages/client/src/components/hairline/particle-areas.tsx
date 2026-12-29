'use client';

import * as React from 'react';
import type { ParticleBand } from './chart-particles';
import { type ParticleHandle, ParticleLayer } from './particle-layer';

type Area = { id: string; upper: number[]; lower: number[]; shown: boolean };
type Props = {
  bands: Area[];
  colors: string[];
  width: number;
  height: number;
  top: number;
  pad: number;
  max: number;
  reduced: boolean;
  active: number | null;
};

/** Interpolate in plot space. Counts and percentages have different units but share the same pixels. */
export function ParticleAreas({
  bands,
  colors,
  width,
  height,
  top,
  pad,
  max,
  reduced,
  active,
}: Props) {
  const layer = React.useRef<ParticleHandle>(null);
  const positions = React.useRef(new Map<string, ParticleBand>());
  const dots = React.useRef<(HTMLSpanElement | null)[]>([]);
  const point = React.useRef(active);
  const n = bands[0]?.upper.length ?? 0;
  const xs = React.useMemo(
    () =>
      Array.from({ length: n }, (_, i) =>
        n === 1 ? width / 2 : pad + ((width - 2 * pad) * i) / (n - 1),
      ),
    [width, n, pad],
  );

  React.useLayoutEffect(() => {
    point.current = active;
    if (active == null) return;
    bands.forEach(({ id }, i) => {
      const dot = dots.current[i],
        y = positions.current.get(id)?.upper[active];
      if (dot && y != null) dot.style.translate = `-50% ${y}px`;
    });
  }, [active, bands]);

  React.useLayoutEffect(() => {
    const previous = positions.current;
    const y = (v: number) => height - ((height - top) * Math.max(0, v)) / max;
    const targets = bands.map(({ id, upper, lower, shown }) => {
      const old = previous.get(id);
      const start = old?.xs.length === n ? old : undefined;
      const end = { upper: upper.map(y), lower: lower.map(y) };
      const current: ParticleBand & { lower: number[] } = {
        xs,
        upper: [],
        lower: [],
        motion: [],
        opacity: 0,
      };
      return { id, start, end, current, shown };
    });
    // A parent may pass a fresh array of identical values. Leave a settled plot asleep.
    const ids = Array.from(previous.keys());
    if (
      targets.length &&
      previous.size === targets.length &&
      targets.every(
        ({ id, start, end, shown }, i) =>
          start?.xs === xs &&
          start.opacity === Number(shown) &&
          start.motion.every((v) => !v) &&
          start.upper.every((v, j) => v === end.upper[j] && start.lower?.[j] === end.lower[j]) &&
          ids[i] === id,
      )
    )
      return;

    const next = targets.map(({ current }) => current);
    positions.current = new Map(targets.map(({ id, current }) => [id, current]));
    let frame = 0;
    const begin = performance.now();
    const draw = (now: number) => {
      const elapsed = reduced ? 1100 : now - begin;
      targets.forEach(({ start, end, current, shown }, s) => {
        const fade = Math.min(1, Math.max(0, elapsed / 720));
        const opacity = start?.opacity ?? 0;
        current.opacity = opacity + (Number(shown) - opacity) * fade;
        for (let i = 0; i < n; i++) {
          const delay = (360 * i) / Math.max(1, n - 1);
          const t = Math.min(1, Math.max(0, (elapsed - delay) / 740));
          const p = t * t * (3 - 2 * t);
          const a = start?.upper[i] ?? height,
            b = start?.lower?.[i] ?? height;
          const da = end.upper[i] - a,
            db = end.lower[i] - b;
          current.upper[i] = a + p * da;
          current.lower[i] = b + p * db;
          const distance = Math.min(1, (Math.abs(da) + Math.abs(db)) / 48);
          current.motion[i] = Math.max(
            (start?.motion[i] ?? 0) * (1 - p),
            4 * p * (1 - p) * distance,
          );
        }
        const dot = dots.current[s],
          j = point.current;
        if (dot && j != null) dot.style.translate = `-50% ${current.upper[j]}px`;
      });
      layer.current?.paint(next);
      if (elapsed < 1100) frame = requestAnimationFrame(draw);
    };
    if (targets.length && n) draw(begin);
    else layer.current?.paint([]);
    return () => cancelAnimationFrame(frame);
  }, [bands, max, xs, n, height, top, reduced]);

  return (
    <>
      <ParticleLayer ref={layer} width={width} height={height} colors={colors} />
      {bands.map(({ id, shown }, i) => (
        <span
          aria-hidden="true"
          key={id}
          ref={(node) => {
            dots.current[i] = node;
          }}
          className="pointer-events-none absolute -top-[5px] size-2.5 rounded-full shadow-[0_0_0_2px_var(--background)]"
          style={{
            left: xs[active ?? 0],
            background: colors[i],
            opacity: active != null && shown ? 1 : 0,
            transition: reduced ? 'none' : 'opacity 160ms ease-out',
          }}
        />
      ))}
    </>
  );
}
