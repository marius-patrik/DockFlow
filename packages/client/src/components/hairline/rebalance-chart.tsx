'use client';

import * as React from 'react';
import { NumberRoll } from './number-roll';
import { HEADROOM } from './rebalance-draw';
import {
  type Allocation,
  ceiling,
  clamp,
  distribute,
  type Exchange,
  exchange,
  pickup,
} from './rebalance-layout';
import { type Grip, rebalanceMotion } from './rebalance-motion';
import { TextMorph } from './text-morph';
import { useInteractionReducedMotion } from './ui-interaction-motion';

export type { Allocation };
export interface RebalanceChartProps {
  data: Allocation[];
  title?: string;
  unit?: string;
  onChange?: (next: Allocation[]) => void;
  className?: string;
}

type Selection = Grip & { to: number };
type Drag = Grip & { id: number; rect: DOMRect; x: number; y: number; moved: boolean };
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40';
const action = `h-8 rounded-full px-2 text-[11px] @[18rem]:px-3 @[18rem]:text-xs font-medium cursor-pointer disabled:cursor-default disabled:opacity-40 transition-[opacity,background-color,scale] active:scale-[0.97] motion-reduce:transition-none ${focus}`;

// Neighbouring columns share a hue, so a path across the chart also travels through its palette.
function tint(i: number, n: number) {
  const t = i / Math.max(1, n - 1);
  const left = t < 0.5 ? 3 : 1,
    right = t < 0.5 ? 1 : 4;
  const weight = t < 0.5 ? 1 - 2 * t : 2 - 2 * t;
  const ink = `color-mix(in oklab, var(--chart-${left}, var(--primary)) ${weight * 100}%, var(--chart-${right}, var(--primary)))`;
  return { color: ink, backgroundColor: `color-mix(in oklab, ${ink} 44%, var(--foreground))` };
}

export function RebalanceChart(props: RebalanceChartProps) {
  const data = props.data.map(({ label, value }) => ({
    label,
    value: Number.isSafeInteger(value) && value > 0 ? value : 0,
  }));
  if (!Number.isSafeInteger(data.reduce((s, d) => s + d.value, 0)))
    throw new RangeError('The allocation total must be a safe integer.');
  return <AllocationEditor key={JSON.stringify(data)} {...props} data={data} />;
}

function AllocationEditor({
  data,
  title = 'Open tickets',
  unit = 'tickets',
  onChange,
  className = '',
}: RebalanceChartProps) {
  const reduced = useInteractionReducedMotion();
  const [initial] = React.useState(() => data.map((d) => d.value));
  const [history, setHistory] = React.useState<Exchange[]>([]);
  const current = history.at(-1)?.after ?? initial;
  const plan = React.useMemo(() => distribute(current), [current]);
  const n = data.length;
  const total = initial.reduce((a, b) => a + b, 0);
  const [selection, setSelection] = React.useState<Selection | null>(null);
  const [message, setMessage] = React.useState('');
  const [hover, setHover] = React.useState<Grip | null>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const engine = React.useRef<ReturnType<typeof rebalanceMotion> | null>(null);
  const drag = React.useRef<Drag | null>(null);
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);
  const hint = React.useId();

  React.useLayoutEffect(() => {
    const controller = rebalanceMotion(canvas.current!, initial);
    engine.current = controller;
    return () => {
      controller.dispose();
      engine.current = null;
    };
  }, [initial]);
  React.useLayoutEffect(() => engine.current?.reduced(reduced), [reduced]);
  const grip = selection ?? hover;
  React.useLayoutEffect(() => {
    engine.current?.highlight(grip ? { index: grip.from, count: grip.count } : undefined);
  }, [grip]);

  function clear() {
    drag.current = null;
    setSelection(null);
    setHover(null);
  }
  function cancel() {
    clear();
    engine.current?.cancel();
  }
  function apply(change: Exchange, undo = false) {
    if (!change.moves.length) return;
    clear();
    engine.current?.play(change, undo);
    setHistory(undo ? history.slice(0, -1) : [...history, change]);
    const next = undo ? change.before : change.after;
    const amount = change.moves.reduce((sum, move) => sum + move.count, 0);
    setMessage(undo ? 'Undone' : `${amount} moved`);
    onChange?.(data.map((d, i) => ({ ...d, value: next[i] })));
  }
  function move({ from, count }: Grip, to: number) {
    if (from === to || !count) return cancel();
    apply(exchange(current, [{ from, to, count }]));
  }
  function select(index: number, count = 1) {
    if (selection) return move(selection, index);
    if (n > 1 && current[index]) {
      setHover(null);
      setSelection({ from: index, count, to: index });
    }
  }

  const column = (x: number, rect: DOMRect) =>
    clamp(Math.floor(((x - rect.left) * n) / rect.width), n - 1);
  const countAt = (i: number, y: number, rect: DOMRect) =>
    pickup(
      current[i],
      y - rect.top - HEADROOM,
      rect.height - HEADROOM,
      Math.max(ceiling(initial), ceiling(current)),
    );

  function pointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) {
      if (n < 2 || selection || e.pointerType !== 'mouse') return;
      const rect = e.currentTarget.getBoundingClientRect();
      const from = column(e.clientX, rect),
        count = countAt(from, e.clientY, rect);
      if (hover?.from !== from || hover.count !== count) setHover(count ? { from, count } : null);
      return;
    }
    if (
      d.id !== e.pointerId ||
      d.count === 0 ||
      (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5)
    )
      return;
    d.moved = true;
    const to = column(e.clientX, d.rect);
    if (selection?.to !== to || selection.from !== d.from)
      setSelection({ from: d.from, count: d.count, to });
    engine.current?.pull(
      current,
      { from: d.from, count: d.count, to },
      e.clientX - d.rect.left,
      e.clientY - d.rect.top,
    );
  }

  function key(e: React.KeyboardEvent, i: number) {
    if (drag.current) return;
    if (selection && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const count = Math.max(
        1,
        Math.min(current[selection.from], selection.count + (e.key === 'ArrowUp' ? 1 : -1)),
      );
      setSelection({ ...selection, count });
      return;
    }
    const moves: Record<string, number> = {
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      Home: 0,
      End: n - 1,
    };
    if (Object.hasOwn(moves, e.key)) {
      e.preventDefault();
      const to = clamp(moves[e.key], n - 1);
      buttons.current[to]?.focus();
      if (selection) setSelection({ ...selection, to });
    }
  }

  const target = selection && selection.from !== selection.to ? selection.to : null;
  const status = selection
    ? target === null
      ? 'Choose a bar'
      : `${data[selection.from].label} → ${data[target].label}`
    : hover
      ? `Move from ${data[hover.from].label}`
      : !total
        ? `No ${unit}`
        : plan.moves.length
          ? 'Drag between bars'
          : 'Evenly split';
  const detail = grip ? `${grip.count} of ${current[grip.from]}` : message || `${total} ${unit}`;
  return (
    <div
      className={`@container w-full rounded-[22px] bg-background text-foreground shadow-[0_0_0_1px_var(--border)] ${className}`}
    >
      <div className="p-3 @[18rem]:p-4 @md:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground @[18rem]:text-[13px]">{title}</p>
            <p className="mt-1 text-[28px] font-medium leading-none tracking-[-0.04em] @md:text-[36px]">
              <NumberRoll value={total} />
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              className={`${action} hover:bg-accent`}
              disabled={!history.length && !selection}
              onClick={() => (selection ? cancel() : apply(history[history.length - 1], true))}
            >
              <TextMorph>{selection ? 'Cancel' : 'Undo'}</TextMorph>
            </button>
            <button
              type="button"
              className={`${action} bg-primary text-primary-foreground`}
              disabled={!plan.moves.length}
              onClick={() => apply(plan)}
            >
              Balance
            </button>
          </div>
        </div>

        <div
          className="mt-3"
          role="group"
          aria-label={title}
          aria-describedby={hint}
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancel();
          }}
        >
          <div
            className="relative h-[218px] touch-none select-none @md:h-[264px]"
            onPointerDown={(e) => {
              if (n < 2 || e.button !== 0 || !e.isPrimary || drag.current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const from = column(e.clientX, rect),
                count = countAt(from, e.clientY, rect);
              if (!selection && !count) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              if (selection) {
                drag.current = {
                  from,
                  count: 0,
                  rect,
                  x: e.clientX,
                  y: e.clientY,
                  id: e.pointerId,
                  moved: false,
                };
                return;
              }
              buttons.current[from]?.focus({ preventScroll: true });
              setHover({ from, count });
              drag.current = {
                from,
                count,
                rect,
                x: e.clientX,
                y: e.clientY,
                id: e.pointerId,
                moved: false,
              };
            }}
            onPointerMove={pointerMove}
            onPointerLeave={() => {
              if (!drag.current) setHover(null);
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              drag.current = null;
              const r = d.rect;
              if (
                e.clientX < r.left ||
                e.clientX > r.right ||
                e.clientY < r.top ||
                e.clientY > r.bottom + 38
              )
                return cancel();
              if (d.count === 0 && selection) return move(selection, column(e.clientX, r));
              if (!d.moved) return select(d.from, d.count);
              move(d, column(e.clientX, r));
            }}
            onLostPointerCapture={(e) => {
              if (drag.current?.id === e.pointerId) cancel();
            }}
          >
            <canvas
              ref={canvas}
              aria-hidden="true"
              className="absolute inset-0 h-full w-full cursor-grab text-foreground will-change-transform active:cursor-grabbing"
            >
              {data.map((_, i) => (
                <span key={i} style={tint(i, n)} />
              ))}
            </canvas>
          </div>
          <div className="mt-1 flex">
            {data.map(({ label }, i) => (
              <button
                key={i}
                type="button"
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                onKeyDown={(e) => key(e, i)}
                aria-label={`${label}, ${current[i]} ${unit}`}
                aria-pressed={selection?.from === i}
                className={`min-w-0 flex-1 cursor-pointer rounded-xl py-1.5 transition-colors duration-200 hover:bg-accent ${focus} ${target === i || grip?.from === i ? 'bg-muted' : ''}`}
                onClick={() => select(i)}
              >
                <span className="block text-[14px] font-medium tabular-nums @md:text-base">
                  <NumberRoll value={current[i]} duration={780} />
                </span>
                <span className="block truncate text-[10px] text-muted-foreground @[18rem]:text-[11px] @md:text-xs">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex h-10 items-end justify-between gap-1 border-t border-border text-[11px] text-muted-foreground @[18rem]:text-xs @md:text-[13px]">
          <span className="min-w-0 truncate pb-1">
            <TextMorph>{status}</TextMorph>
          </span>
          <span className="shrink-0 pb-1 tabular-nums text-foreground">
            {grip ? detail : <TextMorph>{detail}</TextMorph>}
          </span>
        </div>
        <p id={hint} className="sr-only">
          Choose a person. Up and down change the amount. Move left or right and press Enter to
          transfer. Escape cancels.
        </p>
        <p className="sr-only" role="status">
          {selection ? `${status}, ${selection.count} ${unit}` : message}
        </p>
        <div className="sr-only">
          <table>
            <caption>{title}</caption>
            <tbody>
              {data.map((d, i) => (
                <tr key={i}>
                  <th scope="row">{d.label}</th>
                  <td>{current[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
