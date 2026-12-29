'use client';

import * as React from 'react';
import { drawBand, type ParticleBand } from './chart-particles';

export type ParticleHandle = { paint: (bands: ParticleBand[]) => void };
type Props = { width: number; height: number; colors: string[]; ref: React.Ref<ParticleHandle> };

/** One transparent layer per plot. The owning chart supplies the clock, including held frames. */
export function ParticleLayer({ width, height, colors, ref }: Props) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const visible = React.useRef(true);
  const last = React.useRef<ParticleBand[]>([]);
  const palette = React.useRef<{ ink: string; light: string }[]>([]);
  const paint = React.useCallback(
    (bands: ParticleBand[]) => {
      last.current = bands;
      if (!visible.current) return;
      const ctx = canvas.current?.getContext('2d');
      if (!ctx || !width || !height) return;
      ctx.clearRect(0, 0, width, height);
      bands.forEach((band, i) => {
        const tint = palette.current[i];
        if (tint && band.opacity !== 0)
          drawBand(ctx, width, height, band, tint.ink, tint.light, i, bands.length);
      });
    },
    [width, height],
  );

  React.useImperativeHandle(ref, () => ({ paint }), [paint]);
  React.useLayoutEffect(() => {
    const node = canvas.current;
    if (!node || !width || !height) return;
    const refresh = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      node.width = Math.round(width * scale);
      node.height = Math.round(height * scale);
      node.getContext('2d')?.setTransform(node.width / width, 0, 0, node.height / height, 0, 0);
      palette.current = Array.from(node.children, (child) => {
        const style = getComputedStyle(child);
        return { ink: style.color, light: style.backgroundColor };
      });
      paint(last.current);
    };
    refresh();
    const visibility = new IntersectionObserver(([entry]) => {
      const resume = entry.isIntersecting && !visible.current;
      visible.current = entry.isIntersecting;
      if (resume) paint(last.current);
    });
    visibility.observe(node);
    const observer = new MutationObserver(refresh);
    for (let el = node.parentElement; el; el = el.parentElement) {
      observer.observe(el, { attributeFilter: ['class', 'data-theme'] });
    }
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', refresh);
    window.addEventListener('resize', refresh);
    return () => {
      visibility.disconnect();
      observer.disconnect();
      scheme.removeEventListener('change', refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [paint, width, height, colors]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 will-change-transform"
      style={{ width, height }}
    >
      {colors.map((color) => (
        <span
          key={color}
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 36%, var(--foreground))` }}
        />
      ))}
    </canvas>
  );
}
