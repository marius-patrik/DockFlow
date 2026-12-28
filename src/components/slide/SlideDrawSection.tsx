import { useEffect, useRef, useState } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import {
  type DrawTool,
  INK_WIDTHS_PT,
  inkToShape,
  isInk,
  PEN_PRESETS,
  type PenPreset,
  recogniseInk,
  replayDurationMs,
} from '@/lib/slide-ink';
import type { Slide, SlideShape } from '@/lib/slide-model';

export interface DrawState {
  tool: DrawTool | null;
  pen: PenPreset;
  customPens: PenPreset[];
  /** Larger ribbon spacing / hit targets. */
  touchMode: boolean;
  /** Only stylus (pen pointerType) draws; touch/mouse ignored. */
  stylusOnly: boolean;
  rulerReadout: string;
  replayAtMs: number | null;
}

export const IDLE_DRAW: DrawState = {
  tool: null,
  pen: PEN_PRESETS[0],
  customPens: [],
  touchMode: false,
  stylusOnly: false,
  rulerReadout: '',
  replayAtMs: null,
};

const TOOLS: Array<{ id: DrawTool; label: string }> = [
  { id: 'pen', label: 'Pen' },
  { id: 'highlighter', label: 'Highlighter' },
  { id: 'pencil', label: 'Pencil' },
  { id: 'freeform', label: 'Freeform' },
  { id: 'stroke-eraser', label: 'Stroke eraser' },
  { id: 'point-eraser', label: 'Point eraser' },
  { id: 'lasso', label: 'Lasso select' },
  { id: 'ruler', label: 'Ruler line' },
];

export function SlideDrawSection(props: {
  slide: Slide;
  selected: SlideShape | null;
  draw: DrawState;
  onDraw: (draw: DrawState) => void;
  onShapes: (shapes: SlideShape[]) => void;
  onSelectShapes: (ids: string[]) => void;
}) {
  const { draw, slide, selected } = props;
  const inkShapes = slide.shapes.filter(isInk);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef(0);
  const duration = replayDurationMs(slide.shapes);
  const pad = draw.touchMode ? 'px-3 py-2.5 text-sm' : 'px-2 py-1 text-xs';

  // biome-ignore lint/correctness/useExhaustiveDependencies: replay loop restarts on play/speed/duration only; draw/props.onDraw are the loop's own output, adding them would restart it every frame
  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - (draw.replayAtMs ?? 0) / speed;
    const tick = () => {
      const at = (performance.now() - start) * speed;
      if (at >= duration) {
        props.onDraw({ ...draw, replayAtMs: duration });
        setPlaying(false);
        return;
      }
      props.onDraw({ ...draw, replayAtMs: at });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, speed, duration]);

  const setPen = (pen: PenPreset) => props.onDraw({ ...draw, pen, tool: pen.tool });
  const recognised = selected && isInk(selected) ? recogniseInk(selected.inkPoints) : null;

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">Draw</h3>
      <div className="flex flex-wrap gap-1">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={draw.tool === t.id}
            className={`rounded-md border ${pad} ${draw.tool === t.id ? 'bg-accent' : ''}`}
            onClick={() =>
              props.onDraw({
                ...draw,
                tool: draw.tool === t.id ? null : t.id,
                pen:
                  t.id === 'pen' || t.id === 'highlighter' || t.id === 'pencil'
                    ? { ...draw.pen, tool: t.id }
                    : draw.pen,
              })
            }
          >
            {t.label}
          </button>
        ))}
      </div>
      {draw.tool && <p className="text-xs text-muted-foreground">Draw on the slide canvas.</p>}
      {draw.rulerReadout && <p className="text-xs">{draw.rulerReadout}</p>}

      <fieldset className="m-0 flex min-w-0 flex-wrap gap-1 border-0 p-0" aria-label="Pen sets">
        {[...PEN_PRESETS, ...draw.customPens].map((pen) => (
          <button
            key={pen.id}
            type="button"
            aria-pressed={draw.pen.id === pen.id}
            className={`flex items-center gap-1 rounded-md border ${pad} ${draw.pen.id === pen.id ? 'bg-accent' : ''}`}
            onClick={() => setPen(pen)}
          >
            <span
              className="inline-block rounded-full"
              style={{
                width: Math.max(4, Math.min(14, pen.widthPt)),
                height: Math.max(4, Math.min(14, pen.widthPt)),
                background: pen.color,
                opacity: pen.opacity,
              }}
            />
            {pen.label}
          </button>
        ))}
      </fieldset>
      <div className="flex items-center gap-2">
        <ColorPicker
          value={draw.pen.color}
          onChange={(color) => setPen({ ...draw.pen, id: 'custom', label: 'Custom', color })}
        />
        <select
          aria-label="Ink thickness"
          className="rounded-md border bg-transparent px-2 py-1 text-sm"
          value={draw.pen.widthPt}
          onChange={(e) =>
            setPen({ ...draw.pen, id: 'custom', label: 'Custom', widthPt: Number(e.target.value) })
          }
        >
          {INK_WIDTHS_PT.map((w) => (
            <option key={w} value={w}>
              {w} pt
            </option>
          ))}
        </select>
        <button
          type="button"
          className={`rounded-md border ${pad}`}
          onClick={() =>
            props.onDraw({
              ...draw,
              customPens: [
                ...draw.customPens,
                {
                  ...draw.pen,
                  id: `custom-${Date.now()}`,
                  label: `My pen ${draw.customPens.length + 1}`,
                },
              ],
            })
          }
        >
          Add pen
        </button>
        {draw.customPens.length > 0 && (
          <button
            type="button"
            className={`rounded-md border ${pad}`}
            onClick={() => props.onDraw({ ...draw, customPens: draw.customPens.slice(0, -1) })}
          >
            Remove pen
          </button>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-xs text-muted-foreground">Transparency</span>
        <input
          type="range"
          min={0}
          max={90}
          value={Math.round((1 - draw.pen.opacity) * 100)}
          onChange={(e) =>
            setPen({
              ...draw.pen,
              id: 'custom',
              label: 'Custom',
              opacity: 1 - Number(e.target.value) / 100,
            })
          }
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draw.touchMode}
          onChange={(e) => props.onDraw({ ...draw, touchMode: e.target.checked })}
        />
        Touch mode (larger spacing)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draw.stylusOnly}
          onChange={(e) => props.onDraw({ ...draw, stylusOnly: e.target.checked })}
        />
        Draw with stylus only (pressure + tilt)
      </label>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className={`rounded-md border ${pad}`}
          disabled={!inkShapes.length}
          onClick={() => props.onShapes(slide.shapes.filter((s) => !isInk(s)))}
        >
          Erase all ink ({inkShapes.length})
        </button>
        <button
          type="button"
          className={`rounded-md border ${pad}`}
          disabled={!selected || !isInk(selected)}
          onClick={() => {
            if (!selected) return;
            const converted = inkToShape(selected, true);
            if (converted)
              props.onShapes(slide.shapes.map((s) => (s.id === selected.id ? converted : s)));
          }}
        >
          Ink to Shape{recognised ? ` (${recognised})` : ' / Freeform'}
        </button>
      </div>

      {selected && isInk(selected) && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Ink formatting</span>
          <div className="flex items-center gap-2">
            <ColorPicker
              value={selected.lineColor}
              onChange={(lineColor) =>
                props.onShapes(
                  slide.shapes.map((s) =>
                    s.id === selected.id ? { ...s, lineColor, color: lineColor } : s,
                  ),
                )
              }
            />
            <select
              aria-label="Selected ink thickness"
              className="rounded-md border bg-transparent px-2 py-1 text-sm"
              value={selected.inkWidthPt}
              onChange={(e) =>
                props.onShapes(
                  slide.shapes.map((s) =>
                    s.id === selected.id ? { ...s, inkWidthPt: Number(e.target.value) } : s,
                  ),
                )
              }
            >
              {INK_WIDTHS_PT.map((w) => (
                <option key={w} value={w}>
                  {w} pt
                </option>
              ))}
            </select>
            <select
              aria-label="Selected ink line style"
              className="rounded-md border bg-transparent px-2 py-1 text-sm"
              value={selected.dash}
              onChange={(e) =>
                props.onShapes(
                  slide.shapes.map((s) =>
                    s.id === selected.id ? { ...s, dash: e.target.value as SlideShape['dash'] } : s,
                  ),
                )
              }
            >
              <option value="solid">Solid</option>
              <option value="dash">Dash</option>
              <option value="dot">Dot</option>
            </select>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          Ink Replay{duration ? ` · ${(duration / 1000).toFixed(1)}s` : ''}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            className={`rounded-md border ${pad}`}
            disabled={!duration}
            onClick={() => {
              if (!playing && (draw.replayAtMs ?? 0) >= duration)
                props.onDraw({ ...draw, replayAtMs: 0 });
              setPlaying(!playing);
            }}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <select
            aria-label="Replay speed"
            className="rounded-md border bg-transparent px-2 py-1 text-sm"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            {[0.5, 1, 2, 4].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`rounded-md border ${pad}`}
            disabled={draw.replayAtMs === null}
            onClick={() => {
              setPlaying(false);
              props.onDraw({ ...draw, replayAtMs: null });
            }}
          >
            Show all
          </button>
        </div>
        {draw.replayAtMs !== null && duration > 0 && (
          <input
            type="range"
            aria-label="Replay position"
            min={0}
            max={duration}
            value={Math.min(draw.replayAtMs, duration)}
            onChange={(e) => props.onDraw({ ...draw, replayAtMs: Number(e.target.value) })}
          />
        )}
      </div>
    </section>
  );
}
