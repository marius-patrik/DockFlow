'use client';

import * as React from 'react';
import type { impactMotion } from './impact-motion';
import {
  type PointerSample,
  projectInertia,
  releaseVelocity,
  samplePointer,
} from './ui-interaction-motion';

type Pull = { id: number; start: number; origin: number; travel: number; points: PointerSample[] };

export function useImpactFold(
  engine: React.RefObject<ReturnType<typeof impactMotion> | null>,
  samples: number,
  reduced: boolean,
) {
  const [compare, setCompare] = React.useState(false);
  const drag = React.useRef<Pull | null>(null);
  const suppressClick = React.useRef(false);

  function finish(e: React.PointerEvent, cancel: boolean) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.points.length) return;
    const velocity = releaseVelocity(d.points, e.timeStamp);
    const projected = projectInertia(d.points[d.points.length - 1].x, velocity);
    const next = cancel ? compare : projected > 0.5;
    engine.current?.update(next, samples, reduced);
    setCompare(next);
  }
  const toggle = () => setCompare((c) => !c);
  const markerEvents: React.ButtonHTMLAttributes<HTMLButtonElement> = {
    onPointerDown(e) {
      if (!e.isPrimary || e.button !== 0) return;
      suppressClick.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, start: e.clientX, origin: 0, travel: 1, points: [] };
    },
    onPointerMove(e) {
      const d = drag.current;
      if (!d || e.pointerId !== d.id || !engine.current) return;
      if (!d.points.length) {
        if (Math.abs(e.clientX - d.start) < 4) return;
        const { phase, travel } = engine.current.position();
        d.origin = phase;
        d.travel = Math.max(48, travel);
        d.start = e.clientX;
        suppressClick.current = true;
      }
      const t = Math.min(1, Math.max(0, d.origin + (d.start - e.clientX) / d.travel));
      samplePointer(d.points, t, e.timeStamp);
      if (!reduced) engine.current.scrub(t);
    },
    onPointerUp: (e) => finish(e, false),
    onLostPointerCapture: (e) => finish(e, true),
    onPointerCancel: (e) => finish(e, true),
    onKeyDown(e) {
      if (e.key === 'Escape' && drag.current)
        e.currentTarget.releasePointerCapture(drag.current.id);
    },
    onClick(e) {
      if (!e.detail || !suppressClick.current) toggle();
      suppressClick.current = false;
    },
  };
  return { compare, toggle, markerEvents };
}
