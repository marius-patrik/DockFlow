'use client';

import * as React from 'react';
import {
  breakdown,
  DOT_LIMIT,
  type FunnelRow,
  type FunnelView,
  funnelData,
  initialView,
  OUTCOME,
} from './funnel-data';
import { FunnelPlot, ratio } from './funnel-plot';
import { NumberRoll } from './number-roll';
import { PillSelect } from './pill-select';
import {
  EASE_OUT,
  INTERACTION_FOCUS,
  INTERACTION_PRESS,
  useInteractionReducedMotion,
} from './ui-interaction-motion';

export type { FunnelRow, FunnelView };
export interface ConversionFunnelProps {
  rows: readonly FunnelRow[];
  title?: string;
  onViewChange?: (view: FunnelView) => void;
  className?: string;
}

const action = `inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-medium hover:bg-accent disabled:cursor-default disabled:opacity-35 ${INTERACTION_PRESS} ${INTERACTION_FOCUS}`;

// Move the navigation copy as a unit, including paths that wrap on phones.
function ViewLabel({ children }: { children: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const reduced = useInteractionReducedMotion();
  const previous = React.useRef(children);
  React.useLayoutEffect(() => {
    const changed = previous.current !== children;
    previous.current = children;
    if (!changed || reduced) return;
    const a = ref.current?.animate(
      [
        { opacity: 0, transform: 'translateY(4px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 350, easing: EASE_OUT },
    );
    return () => a?.cancel();
  }, [children, reduced]);
  return (
    <span ref={ref} className="block [overflow-wrap:anywhere]">
      {children}
    </span>
  );
}

export function ConversionFunnel(props: ConversionFunnelProps) {
  const data = React.useMemo(() => funnelData(props.rows), [props.rows]);
  return <Explorer key={JSON.stringify(data.dimensions)} {...props} data={data} />;
}

function Explorer({
  data,
  rows,
  title = 'Checkout sessions',
  onViewChange,
  className = '',
}: ConversionFunnelProps & { data: ReturnType<typeof funnelData> }) {
  const [path, setPath] = React.useState<FunnelView[]>([initialView]);
  const view = path[path.length - 1];
  const report = React.useMemo(() => breakdown(data, view), [data, view]);
  const { groups, total, base, by, outcome, available, next, page, pages } = report;
  const heading = view.filters.map((f) => f.label).join(' / ') || title;
  const back = React.useRef<HTMLButtonElement>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const focusBack = React.useRef(false);
  React.useLayoutEffect(() => {
    if (focusBack.current) back.current?.focus({ preventScroll: true });
    focusBack.current = false;
  }, [path]);

  function change(steps: FunnelView[]) {
    setPath(steps);
    onViewChange?.(steps[steps.length - 1]);
  }
  function update(patch: Partial<FunnelView>) {
    change([...path.slice(0, -1), { ...view, ...patch }]);
  }
  function undo(reset = false) {
    const steps = reset ? [initialView] : path.slice(0, -1);
    if (steps.length === 1) root.current?.focus({ preventScroll: true });
    else back.current?.focus({ preventScroll: true });
    change(steps);
  }
  function select(label: string) {
    if (!next) return;
    focusBack.current = true;
    change([...path, { by: next, page: 0, filters: [...view.filters, { by, label }] }]);
  }

  const nested = path.length > 1;
  const sampled = groups.reduce((sum, g) => sum + g.count, 0) > DOT_LIMIT;
  const caption = outcome
    ? `${outcome} rate`
    : by === OUTCOME
      ? 'Share of sessions'
      : 'Share of total';
  return (
    <div
      ref={root}
      role="group"
      tabIndex={-1}
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && nested && !e.defaultPrevented) {
          e.stopPropagation();
          undo();
        }
      }}
      className={`w-full rounded-[20px] border border-border bg-card text-card-foreground outline-none ${className}`}
    >
      <div data-natural-width="" className="grid grid-cols-[minmax(0,560px)]">
        <div />
      </div>
      <div className="@container w-full">
        <div className="p-3 @[22rem]:p-4 @[30rem]:p-5">
          <div className="flex items-center justify-between gap-1">
            <div className="min-w-0 flex-1 ps-0.5">
              <div
                className="text-xs font-medium text-muted-foreground @[24rem]:text-[13px]"
                title={heading}
              >
                <ViewLabel>{heading}</ViewLabel>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                <NumberRoll
                  locales="en-US"
                  value={total}
                  duration={660}
                  className="text-[clamp(25px,8cqw,40px)] leading-tight font-medium tracking-[-0.04em]"
                />
                {outcome && base > 0 && (
                  <NumberRoll
                    locales="en-US"
                    value={total / base}
                    format={ratio}
                    duration={600}
                    className="text-xs text-muted-foreground @[24rem]:text-sm"
                  />
                )}
              </div>
            </div>
            {available.length > 1 ? (
              <PillSelect
                options={available.map((key) => ({ value: key, label: key }))}
                label="Group by"
                value={by}
                align="end"
                width={175}
                className="max-w-[45%]"
                onValueChange={(key) => update({ by: key, page: 0 })}
              />
            ) : (
              <span className="max-w-[45%] truncate text-xs font-medium">
                <ViewLabel>{by}</ViewLabel>
              </span>
            )}
          </div>
          <div className="mt-2 flex h-9 items-center justify-between gap-1 border-b border-border pb-2">
            <button
              type="button"
              ref={back}
              onClick={() => undo()}
              disabled={!nested}
              className={`${action} -ms-1 gap-1 disabled:hidden`}
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M14 8H2m5 5L2 8l5-5" />
              </svg>
              Back
            </button>
            <span
              className="min-w-0 truncate ps-0.5 text-[11px] text-muted-foreground @[24rem]:text-xs"
              title={caption}
            >
              <ViewLabel>{caption}</ViewLabel>
            </span>
            {nested ? (
              <button className={`${action} -me-1`} onClick={() => undo(true)} type="button">
                Reset
              </button>
            ) : (
              !!total &&
              next && (
                <span className="text-[11px] text-muted-foreground @[24rem]:text-xs">
                  Select a branch
                </span>
              )
            )}
          </div>
          <div className="py-2">
            {groups.length ? (
              <FunnelPlot rows={rows} report={report} select={select} />
            ) : (
              <p className="grid h-40 place-items-center text-sm text-muted-foreground">
                No sessions in this view
              </p>
            )}
          </div>
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-1 border-t border-border px-0.5 pt-2 text-[11px] text-muted-foreground @[24rem]:text-xs">
            <ViewLabel>{sampled ? 'Dots scaled by count' : '1 dot per session'}</ViewLabel>
            {pages > 1 ? (
              <span className="flex items-center gap-1 tabular-nums">
                <button
                  type="button"
                  aria-label="Previous groups"
                  className={action}
                  disabled={!page}
                  onClick={() => update({ page: page - 1 })}
                >
                  ‹
                </button>
                <NumberRoll value={page + 1} locales="en-US" /> /{' '}
                <NumberRoll value={pages} locales="en-US" />
                <button
                  type="button"
                  aria-label="Next groups"
                  className={action}
                  disabled={page === pages - 1}
                  onClick={() => update({ page: page + 1 })}
                >
                  ›
                </button>
              </span>
            ) : (
              !!total && next && <ViewLabel>{'Next · ' + next}</ViewLabel>
            )}
          </div>
          <p role="status" className="sr-only">
            {heading}, {total} sessions. Grouped by {by}. {caption}. Page {page + 1} of {pages}.
          </p>
          <div className="sr-only">
            <table>
              <caption>
                {heading} by {by}
              </caption>
              <thead>
                <tr>
                  <th>{by}</th>
                  <th>Count</th>
                  <th>{caption}</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.label}>
                    <th scope="row">{g.label}</th>
                    <td>{g.count}</td>
                    <td>{((100 * g.count) / (outcome ? g.base : total)).toFixed(1)}%</td>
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
