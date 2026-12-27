'use client';

import * as React from 'react';
import { distanceLabel, fit, type ImpactChange, type ImpactData, impactData } from './impact-data';
import { impactMotion } from './impact-motion';
import { ImpactWindow } from './impact-window';
import { NumberRoll } from './number-roll';
import { TextMorph } from './text-morph';
import {
  INTERACTION_FOCUS,
  INTERACTION_PRESS,
  useInteractionReducedMotion,
} from './ui-interaction-motion';
import { useImpactFold } from './use-impact-fold';

export type { ImpactChange };
export interface ImpactChartProps {
  title: string;
  event: string;
  /** Equally spaced observations in chronological order, excluding the event itself. */
  before: readonly number[];
  after: readonly number[];
  unit?: string;
  interval?: number;
  intervalUnit?: string;
  better?: 'higher' | 'lower';
  defaultWindow?: number;
  decimals?: number;
  onWindowChange?: (change: ImpactChange) => void;
  className?: string;
}

const format = (n: number, digits: number) => n.toFixed(digits);
const status = (change: number, higher: boolean) =>
  change === 0
    ? 'text-muted-foreground'
    : change > 0 === higher
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-red-600 dark:text-red-400';

export function ImpactChart(props: ImpactChartProps) {
  const data = React.useMemo(
    () => impactData(props.before, props.after),
    [props.before, props.after],
  );
  if (!data)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Need at least two readings on each side of the event.
      </p>
    );
  return <ImpactView key={props.event} {...props} data={data} />;
}

function ImpactView({
  title,
  event,
  data,
  interval = 1,
  intervalUnit = 'm',
  unit = '',
  better = 'higher',
  defaultWindow,
  decimals = 0,
  onWindowChange,
  className = '',
}: ImpactChartProps & { data: ImpactData }) {
  const reduced = useInteractionReducedMotion();
  const [size, setSize] = React.useState(defaultWindow ?? data.count);
  const samples = fit(size, data.count);
  const { before, after, percent } = data.summary(samples);
  const chart = React.useRef<HTMLCanvasElement>(null);
  const marker = React.useRef<HTMLButtonElement>(null);
  const motion = React.useRef<ReturnType<typeof impactMotion> | null>(null);
  const figures = React.useRef<HTMLDivElement>(null);
  const axis = React.useRef<HTMLDivElement>(null);
  const current = React.useRef<number | null>(null);
  const preview = React.useRef<HTMLDivElement>(null);
  const [revision, setRevision] = React.useState(0);
  const distance = (n: number) => distanceLabel(n, interval, intervalUnit);
  const label = distance(samples);
  const { compare, toggle, markerEvents } = useImpactFold(motion, samples, reduced);

  React.useLayoutEffect(() => {
    const engine = impactMotion(chart.current!, marker.current!, data, better);
    motion.current = engine;
    return () => {
      engine.dispose();
      motion.current = null;
    };
  }, [data, better]);
  React.useLayoutEffect(
    () => motion.current?.update(compare, samples, reduced),
    [compare, samples, reduced, data, better],
  );

  function readout(n: number | null, range = samples) {
    const row = figures.current!;
    const i = n ?? range;
    const a = n ? data.past.values[i - 1] : data.past.means[i - 1];
    const b = n ? data.future.values[i - 1] : data.future.means[i - 1];
    row.children[0].lastElementChild!.textContent = format(a, decimals) + unit;
    row.children[1].textContent = '±' + distance(i);
    row.children[2].lastElementChild!.textContent = format(b, decimals) + unit;
  }
  function inspect(n: number | null) {
    if (current.current === n) return;
    current.current = n;
    motion.current?.inspect(n);
    readout(n);
  }
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const u = e.nativeEvent.offsetX / e.currentTarget.clientWidth;
    inspect(
      Math.max(
        1,
        Math.min(samples, 1 + Math.round((compare ? u : Math.abs(2 * u - 1)) * (samples - 1))),
      ),
    );
  }
  function windowSize(n: number, commit: boolean) {
    inspect(null);
    motion.current?.update(compare, n, reduced);
    readout(null, n);
    const [left, right] = Array.from(axis.current!.children);
    left.textContent = compare ? '±' + distance(1) : '−' + distance(n);
    right.textContent = (compare ? '±' : '+') + distance(n);
    const live = preview.current!;
    if (!commit) {
      const change = data.summary(n);
      live.children[0].textContent = format(change.after, decimals);
      const delta = live.children[2];
      const percent = change.percent;
      delta.textContent = percent == null ? '' : `${percent > 0 ? '+' : ''}${+percent.toFixed(1)}%`;
      delta.className =
        'ml-1.5 text-xs @md:text-sm ' + status(change.after - change.before, better === 'higher');
      live.hidden = false;
    } else if (!live.hidden) {
      live.hidden = true;
      // The drag already showed the final value. Roll only on keyboard changes.
      setRevision((r) => r + 1);
    }
    if (commit && samples !== n) {
      setSize(n);
      onWindowChange?.(data.summary(n));
    }
  }
  const caption = `${title}, ${event}. Mean over ${label} before ${format(before, decimals)}${unit}, after ${format(after, decimals)}${unit}.`;
  return (
    <div
      className={`w-full max-w-[600px] overflow-clip rounded-[22px] border border-border bg-card text-foreground [--impact-accent:var(--chart-1,var(--primary))] ${className}`}
    >
      <div className="@container w-full">
        <div className="select-none px-3 pt-4 pb-2.5 tabular-nums @[17rem]:px-4 @md:px-6 @md:pt-5 @md:pb-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-muted-foreground @md:text-sm">
                {title}
                <span className="hidden @[19rem]:inline"> · Avg after</span>
              </div>
              <div
                ref={preview}
                aria-hidden
                hidden
                className="peer mt-1 whitespace-nowrap text-[22px] leading-none font-medium tracking-[-0.04em] @[17rem]:text-[25px] @[20rem]:text-[30px] @md:text-[40px]"
              >
                <span />
                <span className="ml-0.5 text-[0.58em] tracking-tight text-muted-foreground">
                  {unit}
                </span>
                <span />
              </div>
              <div
                key={revision}
                className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-medium peer-[:not([hidden])]:hidden @[17rem]:gap-x-2"
              >
                <span className="whitespace-nowrap text-[22px] leading-none tracking-[-0.04em] @[17rem]:text-[25px] @[20rem]:text-[30px] @md:text-[40px]">
                  <NumberRoll
                    value={after}
                    duration={540}
                    locales="en-US"
                    format={{ minimumFractionDigits: decimals, maximumFractionDigits: decimals }}
                  />
                  <span className="ml-0.5 text-[0.58em] tracking-tight text-muted-foreground">
                    {unit}
                  </span>
                </span>
                {percent !== null && (
                  <span
                    className={`text-xs transition-colors @md:text-sm ${status(after - before, better === 'higher')}`}
                  >
                    <NumberRoll
                      value={percent}
                      duration={540}
                      locales="en-US"
                      format={{ maximumFractionDigits: 1, signDisplay: 'exceptZero' }}
                      suffix="%"
                    />
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-pressed={compare}
              onClick={toggle}
              className={`flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-muted px-3 text-xs font-medium hover:bg-accent @md:h-9 @md:px-4 @md:text-[13px] ${INTERACTION_PRESS} ${INTERACTION_FOCUS}`}
            >
              <svg
                className="hidden @[17rem]:block"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M8 2v12" strokeDasharray="1 2" />
                <path
                  d="M1 5.5 5.5 8 1 10.5M15 5.5 10.5 8 15 10.5"
                  className={`origin-center transition-transform duration-500 motion-reduce:transition-none ${compare ? 'rotate-90' : ''}`}
                />
              </svg>
              <TextMorph>{compare ? 'Timeline' : 'Compare'}</TextMorph>
            </button>
          </div>
          <div className="mt-4 mr-1 ml-8 @md:mt-5 @md:ml-10">
            <div className="flex justify-center">
              <button
                ref={marker}
                type="button"
                {...markerEvents}
                aria-label={`${compare ? 'Show timeline' : 'Compare before and after'} ${event}`}
                className={`flex h-6 max-w-full touch-pan-y cursor-grab items-center gap-1.5 rounded-full bg-muted px-2 text-[11px] font-medium hover:bg-accent active:cursor-grabbing @md:text-xs ${INTERACTION_FOCUS} ${INTERACTION_PRESS}`}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="1.5"
                  aria-hidden
                >
                  <path d="M0 8h5m6 0h5" />
                  <circle cx="8" cy="8" r="3" />
                </svg>
                <span className="truncate">{event}</span>
              </button>
            </div>
            <div className="relative mt-4 h-[158px] @md:h-[210px]">
              {data.ticks.map((tick, i) => (
                <div
                  key={tick}
                  className="absolute inset-x-0 h-px bg-border/60"
                  style={{ bottom: `${(100 * i) / (data.ticks.length - 1)}%` }}
                >
                  <span className="absolute right-full -translate-y-1/2 pr-2 text-[10px] text-muted-foreground @md:text-[11px]">
                    {tick}
                  </span>
                </div>
              ))}
              <canvas
                ref={chart}
                aria-hidden
                className="absolute -inset-y-4 h-[calc(100%_+_2rem)] w-full touch-pan-y cursor-crosshair will-change-transform"
                onPointerMove={point}
                onPointerDown={point}
                onPointerLeave={() => inspect(null)}
                onPointerCancel={() => inspect(null)}
              >
                <span className="text-(--impact-accent)" />
                <span className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-red-600 dark:text-red-400" />
              </canvas>
            </div>
            <div ref={axis} className="mt-2 flex justify-between text-[11px] text-muted-foreground">
              <span>{compare ? '±' + distance(1) : '−' + label}</span>
              <span>{(compare ? '±' : '+') + label}</span>
            </div>
          </div>
          <div
            ref={figures}
            className="mt-3 flex items-center justify-between gap-1 border-t border-border pt-3 text-[11px] text-muted-foreground @md:text-[13px] @max-[17rem]:[&>span]:flex-wrap @max-[17rem]:[&>span]:gap-1 @max-[17rem]:[&>span]:w-14 @max-[17rem]:[&>span:last-child]:justify-end @max-[17rem]:[&>span:nth-child(2)]:text-center"
          >
            <span className="flex items-center gap-1.5">
              <i
                className={`w-3 border-t-[1.5px] border-foreground ${compare ? 'border-dashed' : ''}`}
              />
              Before{' '}
              <b className="font-medium text-foreground">
                {format(before, decimals)}
                {unit}
              </b>
            </span>
            <span className="font-medium">±{label}</span>
            <span className="flex items-center gap-1.5">
              <i className="h-0.5 w-3 bg-(--impact-accent)" />
              After{' '}
              <b className="font-medium text-foreground">
                {format(after, decimals)}
                {unit}
              </b>
            </span>
          </div>
          <ImpactWindow
            data={data}
            samples={samples}
            interval={interval}
            suffix={intervalUnit}
            preview={(n) => windowSize(n, false)}
            commit={(n) => windowSize(n, true)}
          />
          <p role="status" className="sr-only">
            {caption}
          </p>
          <div className="sr-only">
            <table>
              <caption>
                {event} · {title}
              </caption>
              <thead>
                <tr>
                  <th>Distance</th>
                  <th>Before</th>
                  <th>After</th>
                </tr>
              </thead>
              <tbody>
                {data.past.values.slice(0, samples).map((v, i) => (
                  <tr key={i}>
                    <th scope="row">{distance(i + 1)}</th>
                    <td>
                      {v}
                      {unit}
                    </td>
                    <td>
                      {data.future.values[i]}
                      {unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
