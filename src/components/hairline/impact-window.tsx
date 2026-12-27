'use client';

import * as React from 'react';
import { distanceLabel, fit, type ImpactData } from './impact-data';
import { INTERACTION_FOCUS } from './ui-interaction-motion';

type WindowProps = {
  data: ImpactData;
  samples: number;
  interval: number;
  suffix: string;
  preview: (n: number) => void;
  commit: (n: number) => void;
};

export function ImpactWindow({ data, samples, interval, suffix, preview, commit }: WindowProps) {
  const { count, bottom, span } = data;
  const drag = React.useRef<{ id: number; rect: DOMRect; side: number; value: number } | null>(
    null,
  );
  const track = React.useRef<HTMLDivElement>(null);
  const label = distanceLabel(samples, interval, suffix);
  const lines = Math.min(count, 64);
  const position = React.useCallback(
    (n: number) => {
      const node = track.current!;
      const offset = 50 * (1 - n / count);
      node.children[0].setAttribute('style', `transform:translateX(${offset}%)`);
      node.children[1].setAttribute('style', `transform:translateX(-${offset}%)`);
    },
    [count],
  );
  React.useLayoutEffect(() => position(samples), [samples, position]);

  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const fraction = (((e.clientX - d.rect.left) / d.rect.width) * 2 - 1) * d.side;
    const n = fit(fraction * count, count);
    if (n === d.value) return;
    d.value = n;
    position(n);
    preview(n);
  }
  function release(cancel = false) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const n = cancel ? samples : d.value;
    position(n);
    commit(n);
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Time each side of the event"
      aria-valuemin={2}
      aria-valuemax={count}
      aria-valuenow={samples}
      aria-valuetext={`${label} before and after`}
      className={`relative mx-2 flex h-11 touch-pan-y cursor-ew-resize items-center rounded-lg ${INTERACTION_FOCUS}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          release(true);
          return;
        }
        const next = {
          ArrowLeft: samples - 1,
          ArrowDown: samples - 1,
          ArrowRight: samples + 1,
          ArrowUp: samples + 1,
          Home: 2,
          End: count,
        }[e.key];
        if (next !== undefined) {
          e.preventDefault();
          commit(fit(next, count));
        }
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || drag.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        drag.current = {
          rect,
          id: e.pointerId,
          side: e.clientX > rect.left + rect.width / 2 ? 1 : -1,
          value: samples,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={() => release(true)}
      onPointerUp={(e) => {
        if (e.pointerId === drag.current?.id) {
          move(e);
          release();
        }
      }}
      onPointerCancel={() => release(true)}
    >
      <div className="flex h-7 flex-1 items-end overflow-clip rounded-md bg-muted">
        {[data.past, data.future].map((series, side) => (
          <div
            key={side}
            className={`flex h-full w-1/2 items-end justify-around ${side ? 'text-(--impact-accent)' : 'flex-row-reverse text-foreground/65'}`}
          >
            {Array.from({ length: lines }, (_, i) => (
              <span
                key={i}
                className="w-0.5 rounded-t-sm bg-current"
                style={{
                  height: `${10 + (80 * (series.at(1 + (i * (count - 1)) / (lines - 1)) - bottom)) / span}%`,
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute -inset-x-2 h-10 overflow-clip">
        <div ref={track} className="absolute inset-x-2 top-1.5 h-7">
          {[false, true].map((right) => (
            <div key={String(right)} className="absolute inset-0 will-change-transform">
              <span
                className={`absolute inset-y-0 w-full bg-card/75 ${right ? 'left-full' : 'right-full'}`}
              />
              <span
                className={`absolute -inset-y-0.5 grid w-3 place-items-center rounded-full bg-foreground ${right ? '-right-1.5' : '-left-1.5'}`}
              >
                <span className="h-3 w-px bg-card" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
