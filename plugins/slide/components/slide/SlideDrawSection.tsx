import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { inkToShape } from '@dockflow/plugin-slide/functions/ink-to-shape';
import { isInk } from '@dockflow/plugin-slide/functions/is-ink';
import { recogniseInk } from '@dockflow/plugin-slide/functions/recognise-ink';
import { replayDurationMs } from '@dockflow/plugin-slide/functions/replay-duration-ms';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type DrawTool,
  INK_WIDTHS_PT,
  PEN_PRESETS,
  type PenPreset,
} from '../../functions/slide-ink';
import type { Slide, SlideShape } from '../../functions/slide-model';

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
  pen: PEN_PRESETS[0] ?? {
    id: 'pen-black',
    label: 'Pen · black',
    tool: 'pen',
    color: '#111111',
    widthPt: 2.25,
    opacity: 1,
  },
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

  // Replay loop: each frame writes replayAtMs back through onDraw, so
  // depending on draw/onDraw would tear down and restart the loop on
  // every frame. Read the latest draw/onDraw through refs instead;
  // the loop itself is keyed to playing/speed/duration only.
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const onDrawRef = useRef(props.onDraw);
  onDrawRef.current = props.onDraw;
  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - (drawRef.current.replayAtMs ?? 0) / speed;
    const tick = () => {
      const at = (performance.now() - start) * speed;
      if (at >= duration) {
        onDrawRef.current({ ...drawRef.current, replayAtMs: duration });
        setPlaying(false);
        return;
      }
      onDrawRef.current({ ...drawRef.current, replayAtMs: at });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, speed, duration]);

  const setPen = (pen: PenPreset) => props.onDraw({ ...draw, pen, tool: pen.tool });
  const recognised = selected && isInk(selected) ? recogniseInk(selected.inkPoints) : null;

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.draw', { defaultValue: 'Draw' })}</h3>
      <div className="flex flex-wrap gap-1">
        {TOOLS.map((tool) => (
          <Button
            variant="secondary"
            size="default"
            key={tool.id}
            type="button"
            aria-pressed={draw.tool === tool.id}
            data-highlight-active={draw.tool === tool.id || undefined}
            className={`rounded-md border ${pad}`}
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
          </Button>
        ))}
      </div>
      {draw.tool && (
        <p className="text-xs text-muted-foreground">
          {t('slide.drawOnCanvas', { defaultValue: 'Draw on the slide canvas.' })}
        </p>
      )}
      {draw.rulerReadout && <p className="text-xs">{draw.rulerReadout}</p>}

      <fieldset
        className="m-0 flex min-w-0 flex-wrap gap-1 border-0 p-0"
        aria-label={t('slide.drawPenSets', { defaultValue: 'Pen sets' })}
      >
        {[...PEN_PRESETS, ...draw.customPens].map((pen) => (
          <Button
            variant="secondary"
            size="default"
            key={pen.id}
            type="button"
            aria-pressed={draw.pen.id === pen.id}
            data-highlight-active={draw.pen.id === pen.id || undefined}
            className={`flex items-center gap-1 rounded-md border ${pad}`}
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
          </Button>
        ))}
      </fieldset>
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
        <ChoiceSelect
          aria-label={t('slide.drawInkThickness', { defaultValue: 'Ink thickness' })}
          className="rounded-md border bg-transparent px-2 py-1 text-sm"
          value={draw.pen.widthPt}
          onValueChange={(e) =>
            setPen({
              ...draw.pen,
              id: 'custom',
              label: t('slide.drawCustomPen', { defaultValue: 'Custom' }),
              widthPt: Number(e),
            })
          }
        >
          {INK_WIDTHS_PT.map((w) => (
            <option key={w} value={w}>
              {w} pt
            </option>
          ))}
        </ChoiceSelect>
        <Button
          variant="plain"
          size="none"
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
        </Button>
        {draw.customPens.length > 0 && (
          <Button
            variant="plain"
            size="none"
            type="button"
            className={`rounded-md border ${pad}`}
            onClick={() => props.onDraw({ ...draw, customPens: draw.customPens.slice(0, -1) })}
          >
            {t('slide.drawRemovePen', { defaultValue: 'Remove pen' })}
          </Button>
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
        <Checkbox
          checked={draw.touchMode}
          onCheckedChange={(e) => props.onDraw({ ...draw, touchMode: e })}
        />
        {t('slide.drawTouchMode', { defaultValue: 'Touch mode (larger spacing)' })}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={draw.stylusOnly}
          onCheckedChange={(e) => props.onDraw({ ...draw, stylusOnly: e })}
        />
        {t('slide.drawStylusOnly', {
          defaultValue: 'Draw with stylus only (pressure + tilt)',
        })}
      </label>

      <div className="flex flex-wrap gap-1">
        <Button
          variant="plain"
          size="none"
          type="button"
          className={`rounded-md border ${pad}`}
          disabled={!inkShapes.length}
          onClick={() => props.onShapes(slide.shapes.filter((s) => !isInk(s)))}
        >
          {t('slide.drawEraseAllInk', {
            count: inkShapes.length,
            defaultValue: `Erase all ink (${inkShapes.length})`,
          })}
        </Button>
        <Button
          variant="plain"
          size="none"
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
        </Button>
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
            <ChoiceSelect
              aria-label={t('slide.drawSelectedInkThickness', {
                defaultValue: 'Selected ink thickness',
              })}
              className="rounded-md border bg-transparent px-2 py-1 text-sm"
              value={selected.inkWidthPt}
              onValueChange={(e) =>
                props.onShapes(
                  slide.shapes.map((s) =>
                    s.id === selected.id ? { ...s, inkWidthPt: Number(e) } : s,
                  ),
                )
              }
            >
              {INK_WIDTHS_PT.map((w) => (
                <option key={w} value={w}>
                  {w} pt
                </option>
              ))}
            </ChoiceSelect>
            <ChoiceSelect
              aria-label={t('slide.drawSelectedInkLineStyle', {
                defaultValue: 'Selected ink line style',
              })}
              className="rounded-md border bg-transparent px-2 py-1 text-sm"
              value={selected.dash}
              onValueChange={(e) =>
                props.onShapes(
                  slide.shapes.map((s) =>
                    s.id === selected.id ? { ...s, dash: e as SlideShape['dash'] } : s,
                  ),
                )
              }
            >
              <option value="solid">{t('slide.drawSolid', { defaultValue: 'Solid' })}</option>
              <option value="dash">{t('slide.drawDash', { defaultValue: 'Dash' })}</option>
              <option value="dot">{t('slide.drawDot', { defaultValue: 'Dot' })}</option>
            </ChoiceSelect>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('slide.drawInkReplay', { defaultValue: 'Ink Replay' })}
          {duration ? ` · ${(duration / 1000).toFixed(1)}s` : ''}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="plain"
            size="none"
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
          </Button>
          <ChoiceSelect
            aria-label={t('slide.drawReplaySpeed', { defaultValue: 'Replay speed' })}
            className="rounded-md border bg-transparent px-2 py-1 text-sm"
            value={speed}
            onValueChange={(e) => setSpeed(Number(e))}
          >
            {[0.5, 1, 2, 4].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </ChoiceSelect>
          <Button
            variant="plain"
            size="none"
            type="button"
            className={`rounded-md border ${pad}`}
            disabled={draw.replayAtMs === null}
            onClick={() => {
              setPlaying(false);
              props.onDraw({ ...draw, replayAtMs: null });
            }}
          >
            {t('slide.drawShowAll', { defaultValue: 'Show all' })}
          </Button>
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
