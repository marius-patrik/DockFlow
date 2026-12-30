'use client';

import * as React from 'react';
import type { Breakdown, FunnelRow } from './funnel-data';
import { funnelLayout, hitLane } from './funnel-layout';
import { funnelMotion } from './funnel-motion';
import { EASE_OUT, INTERACTION_FOCUS, useInteractionReducedMotion } from './ui-interaction-motion';

export const ratio = { style: 'percent', maximumFractionDigits: 1 } as const;
const percent = new Intl.NumberFormat('en-US', ratio);
const number = new Intl.NumberFormat('en-US');
const tint = (i: number) => `var(--chart-${i + 1}, var(--primary))`;

type PlotProps = {
  rows: readonly FunnelRow[];
  report: Breakdown;
  select: (label: string) => void;
};

export function FunnelPlot({ rows, report, select }: PlotProps) {
  const { groups, outcome, total, next, by } = report;
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const engine = React.useRef<ReturnType<typeof funnelMotion> | null>(null);
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);
  const previous = React.useRef(report);
  const reduced = useInteractionReducedMotion();
  const scene = React.useMemo(() => funnelLayout(rows, groups), [rows, groups]);
  React.useLayoutEffect(() => {
    const controller = funnelMotion(canvas.current!);
    engine.current = controller;
    return () => {
      controller.dispose();
      engine.current = null;
    };
  }, []);
  React.useLayoutEffect(() => engine.current?.show(scene, reduced), [scene, reduced]);
  // A product replaces an outcome, so bring in its label and figures as one
  // row. Rolling unrelated figures into each other implies a change over time.
  React.useLayoutEffect(() => {
    const changed = previous.current !== report;
    previous.current = report;
    if (!changed || reduced) return;
    const animations = buttons.current.map((button, i) =>
      button?.animate(
        [
          { opacity: 0, transform: 'translateX(-10px)' },
          { opacity: 1, transform: 'translateX(0)' },
        ],
        { duration: 420, delay: 50 + 46 * i, easing: EASE_OUT, fill: 'backwards' },
      ),
    );
    return () => animations.forEach((a) => a?.cancel());
  }, [report, reduced]);

  function locate(e: React.MouseEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    return hitLane(scene, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }
  const open = (i: number) => {
    if (!next || !groups[i]?.count) return;
    buttons.current[i]?.focus({ preventScroll: true });
    select(groups[i].label);
  };
  return (
    <div className="relative grid grid-cols-[minmax(0,1fr)_minmax(132px,45%)] items-stretch @[16rem]:grid-cols-[minmax(0,1fr)_minmax(146px,45%)] @[22rem]:grid-cols-[minmax(0,1fr)_minmax(168px,42%)]">
      <div className="relative min-w-0">
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="absolute inset-0 size-full touch-pan-y will-change-transform"
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse') return;
            const lane = locate(e);
            e.currentTarget.style.cursor = next && lane >= 0 ? 'pointer' : 'default';
            engine.current?.focus(lane);
          }}
          onPointerLeave={() => engine.current?.focus(-1)}
          onClick={(e) => open(locate(e))}
        >
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} style={{ color: tint(i) }} />
          ))}
        </canvas>
      </div>
      <div role="group" aria-label={by} className="grid min-h-40 min-w-0 auto-rows-fr">
        {groups.map(({ label, count, base }, i) => {
          const denominator = outcome ? base : total;
          const drill = !!next && count > 0;
          const rate = count / denominator;
          return (
            <button
              type="button"
              key={i}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              aria-disabled={!drill}
              aria-label={`${label}, ${count} of ${denominator}, ${(rate * 100).toFixed(1)}%${drill ? ', break down by ' + next : ''}`}
              title={label}
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse') engine.current?.focus(i);
              }}
              onPointerLeave={() => engine.current?.focus(-1)}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) engine.current?.focus(i);
              }}
              onBlur={() => engine.current?.focus(-1)}
              onClick={() => open(i)}
              className={`my-0.5 flex min-h-14 min-w-0 items-center gap-1.5 rounded-[12px] px-1.5 text-start transition-[background-color,scale] motion-reduce:transition-none @[24rem]:min-h-[68px] @[24rem]:gap-2.5 @[24rem]:px-3 ${INTERACTION_FOCUS} ${drill ? 'cursor-pointer hover:bg-muted active:scale-[0.98]' : 'cursor-default'}`}
            >
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: tint(i), opacity: count ? 1 : 0.3 }}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium [overflow-wrap:anywhere] @[24rem]:text-[14px]">
                  {label}
                </span>
                <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-1 text-[11px] tabular-nums @[24rem]:text-[13px]">
                  <span className="font-medium">
                    {number.format(count)}
                    {outcome && (
                      <span className="text-muted-foreground">
                        <span className="px-px @[24rem]:px-0.5">/</span>
                        {number.format(base)}
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground">{percent.format(rate)}</span>
                </span>
                <span
                  aria-hidden="true"
                  className="mt-1.5 block h-[3px] overflow-clip rounded-full bg-muted-foreground/15"
                >
                  <span
                    className="block size-full origin-left rounded-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
                    style={{ backgroundColor: tint(i), transform: `scaleX(${rate})` }}
                  />
                </span>
              </span>
              <svg
                aria-hidden="true"
                className={`size-3 shrink-0 text-muted-foreground transition-opacity motion-reduce:transition-none ${drill ? '' : 'hidden'}`}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.6"
              >
                <path d="m6 3 5 5-5 5" />
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}
