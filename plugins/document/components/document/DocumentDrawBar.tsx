import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addPen } from '../../functions/add-pen';
import { applyInkToShape } from '../../functions/apply-ink-to-shape';
import { defaultDocumentDrawing } from '../../functions/default-document-drawing';
import { defaultDocumentShape } from '../../functions/default-document-shape';
import {
  type DocumentDrawing,
  DRAWING_WRAPS,
  ERASER_MODES,
  type EraserMode,
  INK_EFFECTS,
  type InkEffect,
  type InkPoint,
  type InkStroke,
  PEN_KINDS,
  type PenDefinition,
  type PenKind,
  strokeBounds,
} from '../../functions/draw';
import { drawingSvg } from '../../functions/drawing-svg';
import { eraseInk } from '../../functions/erase-ink';
import { formatInk } from '../../functions/format-ink';
import { lassoSelect } from '../../functions/lasso-select';
import { moveInk } from '../../functions/move-ink';
import { normalizeDocumentDrawing } from '../../functions/normalize-document-drawing';
import { normalizePenSet } from '../../functions/normalize-pen-set';
import { removePen } from '../../functions/remove-pen';
import { replayDurationMs } from '../../functions/replay-duration-ms';
import { replayStrokes } from '../../functions/replay-strokes';
import { shapeSvg } from '../../functions/shape-svg';
import { SHAPE_CATALOGUE } from '../../functions/shapes';
import { snapToRuler } from '../../functions/snap-to-ruler';
import { getDocumentHost } from '../document-host/get-document-host';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

/**
 * Transient Draw bar (Word Draw tab, parity §4): pointer canvas
 * (mouse/touch/stylus + pressure), custom pen set, erasers, lasso +
 * select modes, ruler, ink replay, ink formatting, Ink to
 * Shape/Math/Text (recognition server-side), shapes gallery,
 * annotation mode and floating-object properties. Engine:
 * packages/client/src/lib/document/draw.ts; contract .agents/requirements/document-draw.md.
 */

type DrawTool = 'ink' | 'select' | 'lasso' | 'eraser';
const PEN_STORAGE = 'dockflow-document-pens';

function selectedDrawing(editor: Editor): DocumentDrawing | null {
  if (!editor.isActive('documentDrawing')) return null;
  return normalizeDocumentDrawing(editor.getAttributes('documentDrawing').drawing);
}

export function DocumentDrawBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const client = getDocumentHost().useDocumentApi();
  const [editing] = useState(() => selectedDrawing(editor) !== null);
  const [drawing, setDrawing] = useState<DocumentDrawing>(
    () => selectedDrawing(editor) ?? defaultDocumentDrawing(),
  );
  const [pens, setPens] = useState<PenDefinition[]>(() => {
    try {
      return normalizePenSet(JSON.parse(readScopedMirror(PEN_STORAGE) ?? 'null'));
    } catch {
      return normalizePenSet(null);
    }
  });
  const [activePenId, setActivePenId] = useState(pens[0]?.id ?? '');
  const [tool, setTool] = useState<DrawTool>('ink');
  const [eraserMode, setEraserMode] = useState<EraserMode>('stroke');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rulerOn, setRulerOn] = useState(false);
  const [rulerAngle, setRulerAngle] = useState(0);
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [lasso, setLasso] = useState<{ x: number; y: number }[]>([]);
  const canvasRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<{
    kind: DrawTool;
    strokeId?: string;
    startedAt: number;
    last?: { x: number; y: number };
  } | null>(null);
  const replayRaf = useRef(0);

  const activePen = pens.find((pen) => pen.id === activePenId) ?? pens[0];
  const display = replayAt === null ? drawing : replayStrokes(drawing, replayAt);

  useEffect(() => {
    try {
      writeScopedMirror(PEN_STORAGE, JSON.stringify(pens));
    } catch {
      // Pen set persistence is best-effort.
    }
  }, [pens]);
  useEffect(() => () => cancelAnimationFrame(replayRaf.current), []);

  const patchPen = (patch: Partial<PenDefinition>) => {
    if (!activePen) return;
    setPens((current) =>
      current.map((pen) => (pen.id === activePen.id ? { ...pen, ...patch } : pen)),
    );
  };

  const toMm = (event: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((event.clientX - rect.left) / rect.width) * drawing.widthCm * 10,
      y: ((event.clientY - rect.top) / rect.height) * drawing.heightCm * 10,
    };
  };

  const onPointerDown = (event: React.PointerEvent) => {
    event.preventDefault();
    canvasRef.current?.setPointerCapture(event.pointerId);
    const at = toMm(event);
    if (tool === 'ink' && activePen) {
      const stroke: InkStroke = {
        id: `stroke-${Date.now()}`,
        pen: drawing.annotation && activePen.pen === 'ballpoint' ? 'markup' : activePen.pen,
        colour: activePen.colour,
        widthMm: activePen.widthMm,
        opacity: activePen.opacity,
        effect: 'none',
        points: [{ ...at, pressure: event.pressure || 0.5, t: 0 }],
      };
      gestureRef.current = { kind: 'ink', strokeId: stroke.id, startedAt: performance.now() };
      setDrawing((current) => ({ ...current, strokes: [...current.strokes, stroke] }));
    } else if (tool === 'eraser') {
      gestureRef.current = { kind: 'eraser', startedAt: performance.now() };
      setDrawing((current) => eraseInk(current, eraserMode, at));
    } else if (tool === 'lasso') {
      gestureRef.current = { kind: 'lasso', startedAt: performance.now() };
      setLasso([at]);
    } else {
      const hit = [...drawing.strokes]
        .reverse()
        .find((stroke) => stroke.points.some((p) => Math.hypot(p.x - at.x, p.y - at.y) <= 3));
      if (hit && !selectedIds.includes(hit.id)) {
        setSelectedIds(event.shiftKey ? [...selectedIds, hit.id] : [hit.id]);
      } else if (!hit && !event.shiftKey) {
        setSelectedIds([]);
      }
      gestureRef.current = { kind: 'select', startedAt: performance.now(), last: at };
    }
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const at = toMm(event);
    if (gesture.kind === 'ink' && gesture.strokeId) {
      const point: InkPoint = {
        ...at,
        pressure: event.pressure || 0.5,
        t: performance.now() - gesture.startedAt,
      };
      setDrawing((current) => ({
        ...current,
        strokes: current.strokes.map((stroke) => {
          if (stroke.id !== gesture.strokeId) return stroke;
          const points = [...stroke.points, point];
          return { ...stroke, points: rulerOn ? snapToRuler(points, rulerAngle) : points };
        }),
      }));
    } else if (gesture.kind === 'eraser') {
      setDrawing((current) => eraseInk(current, eraserMode, at));
    } else if (gesture.kind === 'lasso') {
      setLasso((current) => [...current, at]);
    } else if (gesture.kind === 'select' && gesture.last && selectedIds.length > 0) {
      const dx = at.x - gesture.last.x;
      const dy = at.y - gesture.last.y;
      gesture.last = at;
      setDrawing((current) => moveInk(current, selectedIds, dx, dy));
    }
  };

  const onPointerUp = () => {
    if (gestureRef.current?.kind === 'lasso') {
      setSelectedIds(lassoSelect(drawing, lasso));
      setLasso([]);
    }
    gestureRef.current = null;
    setDrawing((current) => normalizeDocumentDrawing(current));
  };

  const replay = () => {
    const duration = replayDurationMs(drawing);
    if (duration === 0) return;
    const started = performance.now();
    const tick = () => {
      const at = performance.now() - started;
      if (at >= duration) {
        setReplayAt(null);
        return;
      }
      setReplayAt(at);
      replayRaf.current = requestAnimationFrame(tick);
    };
    tick();
  };

  const recognize = async (mode: 'text' | 'math') => {
    try {
      const result = await client.document.draw.recognize.mutate({
        drawing,
        mode,
        strokeIds: selectedIds.length > 0 ? selectedIds : undefined,
      });
      if (result.text) {
        editor.chain().focus().insertContent(result.text).run();
        setStatus(t('document.drawRecognized', 'Recognized: {{text}}', { text: result.text }));
      } else {
        setStatus(t('document.drawNotRecognized', 'Nothing recognized.'));
      }
    } catch {
      setStatus(t('document.drawNotRecognized', 'Nothing recognized.'));
    }
  };

  const commit = () => {
    const next = normalizeDocumentDrawing(drawing);
    if (editing) {
      editor.chain().focus().updateAttributes('documentDrawing', { drawing: next }).run();
    } else {
      editor
        .chain()
        .focus()
        .insertContent({ type: 'documentDrawing', attrs: { drawing: next } } as never)
        .run();
    }
    onClose();
  };

  const selectField = (
    id: string,
    label: string,
    value: string,
    options: readonly string[],
    onChange: (value: string) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <ChoiceSelect
        id={id}
        className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
        value={value}
        onValueChange={(event) => onChange(event)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {t(`document.drawOption.${option}`, option)}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );

  const numberField = (
    id: string,
    label: string,
    value: number,
    step: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        step={step}
        min={min}
        max={max}
        className="h-7 w-16 text-xs"
        value={value}
        onChange={onChange}
      />
    </label>
  );

  const selectionBounds =
    selectedIds.length > 0
      ? drawing.strokes
          .filter((s) => selectedIds.includes(s.id))
          .map(strokeBounds)
          .reduce(
            (acc, b) => ({
              minX: Math.min(acc.minX, b.minX),
              minY: Math.min(acc.minY, b.minY),
              maxX: Math.max(acc.maxX, b.maxX),
              maxY: Math.max(acc.maxY, b.maxY),
            }),
            { minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 },
          )
      : null;

  return (
    <div className="flex shrink-0 flex-col gap-1 border-b border-border bg-(--shell-background) px-2 py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-medium">{t('document.draw', 'Draw')}</span>
        <fieldset className="flex flex-wrap gap-1" aria-label={t('document.drawPens', 'Pens')}>
          {pens.map((pen) => (
            <Button
              key={pen.id}
              size="sm"
              variant={pen.id === activePen?.id ? 'default' : 'ghost'}
              className="h-7 gap-1 text-xs"
              aria-pressed={pen.id === activePen?.id}
              onClick={() => {
                setActivePenId(pen.id);
                setTool('ink');
              }}
            >
              <span
                className="inline-block size-3 rounded-full border border-border"
                style={{ background: pen.colour }}
              />
              {pen.name}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => {
              if (!activePen) return;
              const next = addPen(pens, { ...activePen, name: `${activePen.name} copy` });
              setPens(next);
              setActivePenId(next[next.length - 1]?.id ?? activePen.id);
            }}
          >
            {t('document.drawAddPen', 'Add pen')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={pens.length <= 1}
            onClick={() => {
              if (!activePen) return;
              const next = removePen(pens, activePen.id);
              setPens(next);
              setActivePenId(next[0]?.id ?? activePen.id);
            }}
          >
            {t('document.drawRemovePen', 'Remove pen')}
          </Button>
        </fieldset>
        {activePen
          ? selectField(
              'draw-pen-kind',
              t('document.drawPenKind', 'Pen'),
              activePen.pen,
              PEN_KINDS,
              (v) => patchPen({ pen: v as PenKind }),
            )
          : null}
        <label
          htmlFor="draw-colour"
          className="flex items-center gap-1 text-xs text-muted-foreground"
        >
          {t('document.drawColour', 'Colour')}
          <ColorPicker
            compact
            id="draw-colour"
            label={t('document.drawColour', 'Colour')}
            value={activePen?.colour ?? '#1a1a2e'}
            onChange={(colour) => patchPen({ colour })}
          />
        </label>
        {activePen
          ? numberField(
              'draw-width',
              t('document.drawThickness', 'Thickness mm'),
              activePen.widthMm,
              0.1,
              0.1,
              20,
              (v) => patchPen({ widthMm: v }),
            )
          : null}
        {activePen
          ? numberField(
              'draw-opacity',
              t('document.drawOpacity', 'Opacity'),
              activePen.opacity,
              0.05,
              0.05,
              1,
              (v) => patchPen({ opacity: v }),
            )
          : null}
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="size-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <fieldset className="flex gap-1" aria-label={t('document.drawTools', 'Tools')}>
          {(['ink', 'select', 'lasso', 'eraser'] as const).map((entry) => (
            <Button
              key={entry}
              size="sm"
              variant={tool === entry ? 'default' : 'ghost'}
              className="h-7 text-xs"
              aria-pressed={tool === entry}
              onClick={() => setTool(entry)}
            >
              {t(`document.drawTool.${entry}`, entry)}
            </Button>
          ))}
        </fieldset>
        {selectField(
          'draw-eraser',
          t('document.drawEraser', 'Eraser'),
          eraserMode,
          ERASER_MODES,
          (v) => setEraserMode(v as EraserMode),
        )}
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <Checkbox checked={rulerOn} onCheckedChange={(e) => setRulerOn(e)} />
          {t('document.drawRuler', 'Ruler')}
        </label>
        {numberField(
          'draw-ruler-angle',
          t('document.drawRulerAngle', 'Angle°'),
          rulerAngle,
          5,
          -180,
          180,
          setRulerAngle,
        )}
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={replay}>
          {t('document.drawReplay', 'Replay ink')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          disabled={selectedIds.length === 0}
          onClick={() => setDrawing((c) => applyInkToShape(c, selectedIds))}
        >
          {t('document.drawInkToShape', 'Ink to Shape')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => void recognize('math')}
        >
          {t('document.drawInkToMath', 'Ink to Math')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => void recognize('text')}
        >
          {t('document.drawInkToText', 'Ink to Text')}
        </Button>
        {selectField('draw-effect', t('document.drawEffect', 'Effect'), 'none', INK_EFFECTS, (v) =>
          setDrawing((c) =>
            formatInk(c, selectedIds.length > 0 ? selectedIds : null, { effect: v as InkEffect }),
          ),
        )}
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          disabled={!activePen}
          onClick={() =>
            activePen &&
            setDrawing((c) =>
              formatInk(c, selectedIds.length > 0 ? selectedIds : null, {
                colour: activePen.colour,
                widthMm: activePen.widthMm,
                opacity: activePen.opacity,
              }),
            )
          }
        >
          {t('document.drawFormatInk', 'Format ink')}
        </Button>
        <span className="text-xs text-muted-foreground" role="status">
          {status ||
            t('document.drawStrokeCount', '{{count}} strokes, {{selected}} selected', {
              count: drawing.strokes.length,
              selected: selectedIds.length,
            })}
        </span>
      </div>

      <div
        ref={canvasRef}
        role="application"
        aria-label={t('document.drawCanvas', 'Drawing canvas')}
        className="relative mx-auto w-full max-w-3xl cursor-crosshair touch-none overflow-hidden rounded-md border border-border"
        style={{ aspectRatio: `${drawing.widthCm} / ${drawing.heightCm}` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <img
          alt={display.altText || 'Drawing'}
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full"
          src={`data:image/svg+xml;utf8,${encodeURIComponent(drawingSvg(display))}`}
        />
        {rulerOn ? (
          <div
            className="pointer-events-none absolute top-1/2 left-1/2 h-px w-[150%] bg-destructive/60"
            style={{ transform: `translate(-50%,-50%) rotate(${rulerAngle}deg)` }}
          />
        ) : null}
        {selectionBounds ? (
          <div
            className="pointer-events-none absolute border border-dashed border-primary"
            style={{
              left: `${(selectionBounds.minX / (drawing.widthCm * 10)) * 100}%`,
              top: `${(selectionBounds.minY / (drawing.heightCm * 10)) * 100}%`,
              width: `${((selectionBounds.maxX - selectionBounds.minX) / (drawing.widthCm * 10)) * 100}%`,
              height: `${((selectionBounds.maxY - selectionBounds.minY) / (drawing.heightCm * 10)) * 100}%`,
            }}
          />
        ) : null}
        {lasso.length > 1 ? (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox={`0 0 ${drawing.widthCm * 10} ${drawing.heightCm * 10}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <polygon
              points={lasso.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="currentColor"
              strokeDasharray="2 2"
              strokeWidth="0.4"
            />
          </svg>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs text-muted-foreground">{t('document.shapes', 'Shapes')}</span>
        <div className="flex flex-wrap gap-1">
          {SHAPE_CATALOGUE.slice(0, 18).map((entry) => (
            <Button
              variant="outline"
              size="icon-sm"
              key={entry.id}
              type="button"
              aria-label={entry.id}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border p-1 hover:bg-accent"
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: 'documentShape',
                    attrs: { shape: defaultDocumentShape(entry.id) },
                  } as never)
                  .run()
              }
            >
              <img
                alt=""
                className="h-full w-full"
                src={`data:image/svg+xml;utf8,${encodeURIComponent(shapeSvg(defaultDocumentShape(entry.id)))}`}
              />
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {numberField(
          'draw-canvas-w',
          t('document.drawCanvasWidth', 'Canvas W cm'),
          drawing.widthCm,
          0.5,
          1,
          40,
          (v) => setDrawing((c) => ({ ...c, widthCm: v })),
        )}
        {numberField(
          'draw-canvas-h',
          t('document.drawCanvasHeight', 'Canvas H cm'),
          drawing.heightCm,
          0.5,
          1,
          40,
          (v) => setDrawing((c) => ({ ...c, heightCm: v })),
        )}
        {selectField(
          'draw-wrap',
          t('document.drawWrap', 'Wrap'),
          drawing.wrap,
          DRAWING_WRAPS,
          (v) => setDrawing((c) => ({ ...c, wrap: v as DocumentDrawing['wrap'] })),
        )}
        {selectField(
          'draw-align',
          t('document.drawAlign', 'Align'),
          drawing.align,
          ['left', 'centre', 'right'],
          (v) => setDrawing((c) => ({ ...c, align: v as DocumentDrawing['align'] })),
        )}
        {numberField(
          'draw-rotation',
          t('document.drawRotation', 'Rotation°'),
          drawing.rotation,
          5,
          -360,
          360,
          (v) => setDrawing((c) => ({ ...c, rotation: v })),
        )}
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <Checkbox
            checked={drawing.annotation}
            onCheckedChange={(e) =>
              setDrawing((c) => ({
                ...c,
                annotation: e,
                background: e ? 'transparent' : '#ffffff',
              }))
            }
          />
          {t('document.drawAnnotation', 'Ink over text')}
        </label>
        <label htmlFor="draw-alt" className="flex items-center gap-1 text-xs text-muted-foreground">
          {t('document.drawAltText', 'Alt text')}
          <Input
            id="draw-alt"
            className="h-7 w-36 text-xs"
            value={drawing.altText}
            onChange={(e) => setDrawing((c) => ({ ...c, altText: e.target.value }))}
          />
        </label>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => {
            setDrawing((c) => ({ ...c, strokes: [] }));
            setSelectedIds([]);
          }}
        >
          {t('document.drawClear', 'Clear drawing')}
        </Button>
        <span className="flex-1" />
        <Button size="sm" className="h-7 text-xs" onClick={commit}>
          {editing
            ? t('document.drawUpdate', 'Update drawing')
            : t('document.drawInsert', 'Insert drawing')}
        </Button>
      </div>
    </div>
  );
}
