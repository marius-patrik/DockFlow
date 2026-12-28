import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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

const TOOLS: Array<{ id: DrawTool; labelKey: string; label: string }> = [
  { id: 'pen', labelKey: 'slide.drawPen', label: 'Pen' },
  { id: 'highlighter', labelKey: 'slide.drawHighlighter', label: 'Highlighter' },
  { id: 'pencil', labelKey: 'slide.drawPencil', label: 'Pencil' },
  { id: 'freeform', labelKey: 'slide.drawFreeform', label: 'Freeform' },
  { id: 'stroke-eraser', labelKey: 'slide.drawStrokeEraser', label: 'Stroke eraser' },
  { id: 'point-eraser', labelKey: 'slide.drawPointEraser', label: 'Point eraser' },
  { id: 'lasso', labelKey: 'slide.drawLasso', label: 'Lasso select' },
  { id: 'ruler', labelKey: 'slide.drawRuler', label: 'Ruler line' },
];

export function SlideDrawSection(props: {
  slide: Slide;
  selected: SlideShape | null;
  draw: DrawState;
  onDraw: (draw: DrawState) => void;
  onShapes: (shapes: SlideShape[]) => void;
  onSelectShapes: (ids: string[]) => void;
}) {
  const { t } = useTranslation();
  const { draw, slide, selected } = props;
  const inkShapes = slide.shapes.filter(isInk);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef(0);
  const duration = replayDurationMs(slide.shapes);
  const pad = draw.touchMode ? 'px-3 py-2.5 text-sm' : 'px-2 py-1 text-xs';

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
    // biome-ignore lint/correctness/useExhaustiveDependencies: replay loop reads latest draw via closure restart
  }, [playing, speed, duration]);

  const setPen = (pen: PenPreset) => props.onDraw({ ...draw, pen, tool: pen.tool });
  const recognised = selected && isInk(selected) ? recogniseInk(selected.inkPoints) : null;

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.draw', { defaultValue: 'Draw' })}</h3>
      <div className="flex flex-wrap gap-1">
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            aria-pressed={draw.tool === tool.id}
            className={`rounded-md border ${pad} ${draw.tool === tool.id ? 'bg-accent' : ''}`}
            onClick={() =>
              props.onDraw({
                ...draw,
                tool: draw.tool === tool.id ? null : tool.id,
                pen:
                  tool.id === 'pen' || tool.id === 'highlighter' || tool.id === 'pencil'
                    ? { ...draw.pen, tool: tool.id }
                    : draw.pen,
              })
            }
          >
            {t(tool.labelKey, { defaultValue: tool.label })}
          </button>
        ))}
      </div>
      {draw.tool && (
        <p className="text-xs text-muted-foreground">
          {t('slide.drawOnCanvas', { defaultValue: 'Draw on the slide canvas.' })}
        </p>
      )}
      {draw.rulerReadout && <p className="text-xs">{draw.rulerReadout}</p>}

      <div
        className="flex flex-wrap gap-1"
        role="group"
        aria-label={t('slide.drawPenSets', { defaultValue: 'Pen sets' })}
      >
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
      </div>
      <div className="flex items-center gap-2">
        <ColorPicker
          value={draw.pen.color}
          onChange={(color) =>
            setPen({
              ...draw.pen,
              id: 'custom',
              label: t('slide.drawCustomPen', { defaultValue: 'Custom' }),
              color,
            })
          }
        />
        <select
          aria-label={t('slide.drawInkThickness', { defaultValue: 'Ink thickness' })}
          className="rounded-md border bg-transparent px-2 py-1 text-sm"
          value={draw.pen.widthPt}
          onChange={(e) =>
            setPen({
              ...draw.pen,
              id: 'custom',
              label: t('slide.drawCustomPen', { defaultValue: 'Custom' }),
              widthPt: Number(e.target.value),
            })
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
                  label: t('slide.drawMyPen', {
                    count: draw.customPens.length + 1,
                    defaultValue: `My pen ${draw.customPens.length + 1}`,
                  }),
                },
              ],
            })
          }
        >
          {t('slide.drawAddPen', { defaultValue: 'Add pen' })}
        </button>
        {draw.customPens.length > 0 && (
          <button
            type="button"
            className={`rounded-md border ${pad}`}
            onClick={() => props.onDraw({ ...draw, customPens: draw.customPens.slice(0, -1) })}
          >
            {t('slide.drawRemovePen', { defaultValue: 'Remove pen' })}
          </button>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-xs text-muted-foreground">
          {t('slide.drawTransparency', { defaultValue: 'Transparency' })}
        </span>
        <input
          type="range"
          min={0}
          max={90}
          value={Math.round((1 - draw.pen.opacity) * 100)}
          onChange={(e) =>
            setPen({
              ...draw.pen,
              id: 'custom',
              label: t('slide.drawCustomPen', { defaultValue: 'Custom' }),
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
        {t('slide.drawTouchMode', { defaultValue: 'Touch mode (larger spacing)' })}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draw.stylusOnly}
          onChange={(e) => props.onDraw({ ...draw, stylusOnly: e.target.checked })}
        />
        {t('slide.drawStylusOnly', {
          defaultValue: 'Draw with stylus only (pressure + tilt)',
        })}
      </label>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className={`rounded-md border ${pad}`}
          disabled={!inkShapes.length}
          onClick={() => props.onShapes(slide.shapes.filter((s) => !isInk(s)))}
        >
          {t('slide.drawEraseAllInk', {
            count: inkShapes.length,
            defaultValue: `Erase all ink (${inkShapes.length})`,
          })}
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
          {t('slide.drawInkToShape', { defaultValue: 'Ink to Shape' })}
          {recognised
            ? ` (${recognised})`
            : t('slide.drawOrFreeform', { defaultValue: ' / Freeform' })}
        </button>
      </div>

      {selected && isInk(selected) && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.drawInkFormatting', { defaultValue: 'Ink formatting' })}
          </span>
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
              aria-label={t('slide.drawSelectedInkThickness', {
                defaultValue: 'Selected ink thickness',
              })}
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
              aria-label={t('slide.drawSelectedInkLineStyle', {
                defaultValue: 'Selected ink line style',
              })}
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
              <option value="solid">{t('slide.drawSolid', { defaultValue: 'Solid' })}</option>
              <option value="dash">{t('slide.drawDash', { defaultValue: 'Dash' })}</option>
              <option value="dot">{t('slide.drawDot', { defaultValue: 'Dot' })}</option>
            </select>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('slide.drawInkReplay', { defaultValue: 'Ink Replay' })}
          {duration ? ` · ${(duration / 1000).toFixed(1)}s` : ''}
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
            {playing
              ? t('slide.drawPause', { defaultValue: 'Pause' })
              : t('slide.drawPlay', { defaultValue: 'Play' })}
          </button>
          <select
            aria-label={t('slide.drawReplaySpeed', { defaultValue: 'Replay speed' })}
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
            {t('slide.drawShowAll', { defaultValue: 'Show all' })}
          </button>
        </div>
        {draw.replayAtMs !== null && duration > 0 && (
          <input
            type="range"
            aria-label={t('slide.drawReplayPosition', { defaultValue: 'Replay position' })}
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
const TOOLS: Array<{ id: DrawTool; label: string }> = [
  { id: 'pen', label: 'Pen' },
  { id: 'highlighter', label: 'Highlighter' },
  { id: 'pencil', label: 'Pencil' },
  { id: 'freeform', label: 'Freeform' },
  { id: 'stroke-eraser', label: 'Stroke eraser' },
  { id: 'point-eraser', label: 'Point eraser' },
  { id: 'lasso', label: 'Lasso select' },
  { id: 'ruler', label: 'Ruler line' },
  // biome-ignore lint/correctness/useExhaustiveDependencies: replay loop restarts on play/speed/duration only; draw/props.onDraw are the loop's own output, adding them would restart it every frame
      <h3 className="font-medium">Draw</h3>
        {TOOLS.map((t) => (
            key={t.id}
            aria-pressed={draw.tool === t.id}
            className={`rounded-md border ${pad} ${draw.tool === t.id ? 'bg-accent' : ''}`}
                tool: draw.tool === t.id ? null : t.id,
                  t.id === 'pen' || t.id === 'highlighter' || t.id === 'pencil'
                    ? { ...draw.pen, tool: t.id }
            {t.label}
      {draw.tool && <p className="text-xs text-muted-foreground">Draw on the slide canvas.</p>}
      <fieldset className="m-0 flex min-w-0 flex-wrap gap-1 border-0 p-0" aria-label="Pen sets">
      </fieldset>
          onChange={(color) => setPen({ ...draw.pen, id: 'custom', label: 'Custom', color })}
          aria-label="Ink thickness"
            setPen({ ...draw.pen, id: 'custom', label: 'Custom', widthPt: Number(e.target.value) })
                  label: `My pen ${draw.customPens.length + 1}`,
          Add pen
            Remove pen
        <span className="text-xs text-muted-foreground">Transparency</span>
              label: 'Custom',
        Touch mode (larger spacing)
        Draw with stylus only (pressure + tilt)
          Erase all ink ({inkShapes.length})
          Ink to Shape{recognised ? ` (${recognised})` : ' / Freeform'}
          <span className="text-xs text-muted-foreground">Ink formatting</span>
              aria-label="Selected ink thickness"
              aria-label="Selected ink line style"
              <option value="solid">Solid</option>
              <option value="dash">Dash</option>
              <option value="dot">Dot</option>
          Ink Replay{duration ? ` · ${(duration / 1000).toFixed(1)}s` : ''}
            {playing ? 'Pause' : 'Play'}
            aria-label="Replay speed"
            Show all
            aria-label="Replay position"
