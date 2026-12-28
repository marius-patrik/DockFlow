import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  defaultGreasePencilBrush,
  evaluateGreasePencil,
  GREASE_PENCIL_BRUSHES,
  type GreasePencilOperator,
  type GreasePencilOperatorOptions,
} from '@/lib/blender/grease-pencil';
import type {
  BlenderObject,
  BlenderSceneDocument,
  GreasePencilBrush,
  Vec3,
} from '@/lib/blender/scene-types';

/** Grease Pencil section (slice 36, §14): add presets, canvas stroke
 * capture (optimistic echo drawn locally, committed server-side on
 * release), brushes, layers, materials, keyframes, onion skinning,
 * convert. All edits run through blender.greasePencil* procedures. */
interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject | null;
  frame: number;
  onFrameChange: (frame: number) => void;
  onOperator: (operator: GreasePencilOperator, options?: GreasePencilOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

function NumberField(props: {
  label: string;
  value: number;
  step?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <Input
        id={id}
        type="number"
        step={props.step ?? '0.05'}
        value={Number(props.value.toFixed(4))}
        onChange={(event) => props.onChange(Number(event.target.value) || 0)}
      />
    </label>
  );
}

export function GreasePencilProperties(props: Props) {
  const { t } = useTranslation();
  const [brush, setBrush] = useState<GreasePencilBrush>(() => defaultGreasePencilBrush('pencil'));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Array<{ co: Vec3; pressure: number }>>([]);
  const selected =
    props.selected?.kind === 'greasePencil'
      ? props.selected
      : (props.document.objects.find((o) => o.kind === 'greasePencil') ?? null);
  const data = selected?.greasePencil ?? null;
  const evaluation = data ? evaluateGreasePencil(data, props.frame) : null;

  const canvasPoint = (event: React.PointerEvent): { co: Vec3; pressure: number } => {
    const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 4 - 2;
    const y = 2 - ((event.clientY - rect.top) / rect.height) * 4;
    return { co: [x, y, 0], pressure: event.pressure > 0 ? event.pressure : 1 };
  };

  const commitStroke = () => {
    const samples = drawing.current;
    drawing.current = [];
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    if (!selected || samples.length === 0) return;
    if (brush.kind === 'fill') {
      props.onOperator('fill', {
        objectId: selected.id,
        frame: props.frame,
        seedPoint: samples[0]?.co,
      });
    } else if (brush.kind.startsWith('eraser')) {
      props.onOperator('erase', { objectId: selected.id, frame: props.frame, brush, samples });
    } else if (samples.length >= 2) {
      props.onOperator('draw', { objectId: selected.id, frame: props.frame, brush, samples });
    }
  };

  return (
    <section aria-label={t('greasePencil.title')} className="space-y-3 p-2">
      <p className="text-xs font-medium text-muted-foreground">{t('greasePencil.title')}</p>
      <div className="flex flex-wrap gap-1">
        {(['blank', 'stroke', 'monkey'] as const).map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant="outline"
            onClick={() => props.onOperator('add', { preset })}
          >
            {t(`greasePencil.add_${preset}`)}
          </Button>
        ))}
      </div>
      {!selected || !data ? (
        <p className="text-xs text-muted-foreground">{t('greasePencil.empty')}</p>
      ) : (
        <>
          <canvas
            ref={canvasRef}
            width={480}
            height={320}
            className="h-40 w-full touch-none rounded-md border border-border bg-background"
            aria-label={t('greasePencil.canvas')}
            onPointerDown={(event) => {
              (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
              drawing.current = [canvasPoint(event)];
            }}
            onPointerMove={(event) => {
              if (drawing.current.length === 0) return;
              const point = canvasPoint(event);
              drawing.current.push(point);
              const canvas = canvasRef.current;
              const ctx = canvas?.getContext('2d');
              if (canvas && ctx) {
                const prev = drawing.current[drawing.current.length - 2];
                ctx.strokeStyle = 'currentColor';
                ctx.lineWidth = Math.max(1, brush.radius * 60);
                ctx.beginPath();
                if (prev) {
                  ctx.moveTo(
                    ((prev.co[0] + 2) / 4) * canvas.width,
                    ((2 - prev.co[1]) / 4) * canvas.height,
                  );
                  ctx.lineTo(
                    ((point.co[0] + 2) / 4) * canvas.width,
                    ((2 - point.co[1]) / 4) * canvas.height,
                  );
                  ctx.stroke();
                }
              }
            }}
            onPointerUp={commitStroke}
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs text-muted-foreground">
              {t('greasePencil.brush')}
              <select
                className={selectClass}
                value={brush.kind}
                onChange={(event) =>
                  setBrush(
                    defaultGreasePencilBrush(event.target.value as GreasePencilBrush['kind']),
                  )
                }
              >
                {GREASE_PENCIL_BRUSHES.map((kind) => (
                  <option key={kind} value={kind}>
                    {kind}
                  </option>
                ))}
              </select>
            </label>
            <NumberField
              label={t('greasePencil.frame')}
              value={props.frame}
              step="1"
              onChange={(value) => props.onFrameChange(Math.round(value))}
            />
            <NumberField
              label="Radius"
              value={brush.radius}
              onChange={(radius) => setBrush({ ...brush, radius })}
            />
            <NumberField
              label="Strength"
              value={brush.strength}
              onChange={(strength) => setBrush({ ...brush, strength })}
            />
            <NumberField
              label="Stabilizer"
              value={brush.stabilizer}
              onChange={(stabilizer) => setBrush({ ...brush, stabilizer })}
            />
            <NumberField
              label="Jitter"
              value={brush.jitter}
              onChange={(jitter) => setBrush({ ...brush, jitter })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {evaluation?.strokes.length ?? 0} strokes · {evaluation?.ghosts.length ?? 0} ghosts
            {evaluation?.warnings.length ? ` · ${evaluation.warnings.join('; ')}` : ''}
          </p>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                {t('greasePencil.layers')}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  props.onOperator('layerAdd', { objectId: selected.id, frame: props.frame })
                }
              >
                +
              </Button>
            </div>
            {data.layers.map((layer) => (
              <div key={layer.id} className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  className={`min-w-0 flex-1 truncate text-left ${layer.id === data.activeLayerId ? 'font-semibold' : ''}`}
                  onClick={() =>
                    props.onOperator('layerUpdate', {
                      objectId: selected.id,
                      layerId: layer.id,
                      layer: {},
                    })
                  }
                >
                  {layer.name} ({layer.frames.length} keys)
                </button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    props.onOperator('layerUpdate', {
                      objectId: selected.id,
                      layerId: layer.id,
                      layer: { hide: !layer.hide },
                    })
                  }
                >
                  {layer.hide ? 'Show' : 'Hide'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    props.onOperator('layerMove', {
                      objectId: selected.id,
                      layerId: layer.id,
                      direction: 'up',
                    })
                  }
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    props.onOperator('layerRemove', { objectId: selected.id, layerId: layer.id })
                  }
                >
                  ×
                </Button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['keyframeInsert', 'Insert key'],
                ['keyframeBlank', 'Blank key'],
                ['keyframeDelete', 'Delete key'],
                ['keyframeDuplicate', 'Duplicate key'],
                ['keyframeBreakdown', 'Breakdown'],
              ] as Array<[GreasePencilOperator, string]>
            ).map(([operator, label]) => (
              <Button
                key={operator}
                size="sm"
                variant="outline"
                onClick={() =>
                  props.onOperator(operator, { objectId: selected.id, frame: props.frame })
                }
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <NumberField
              label="Onion before"
              value={data.onion.before}
              step="1"
              onChange={(before) =>
                props.onOperator('updateSettings', {
                  objectId: selected.id,
                  onion: { before: Math.max(0, Math.round(before)) },
                })
              }
            />
            <NumberField
              label="Onion after"
              value={data.onion.after}
              step="1"
              onChange={(after) =>
                props.onOperator('updateSettings', {
                  objectId: selected.id,
                  onion: { after: Math.max(0, Math.round(after)) },
                })
              }
            />
            <NumberField
              label="Onion opacity"
              value={data.onion.opacity}
              onChange={(opacity) =>
                props.onOperator('updateSettings', { objectId: selected.id, onion: { opacity } })
              }
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                {t('greasePencil.materials')}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => props.onOperator('materialAdd', { objectId: selected.id })}
              >
                +
              </Button>
            </div>
            {data.materials.map((material) => (
              <div
                key={material.id}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1 text-xs"
              >
                <span className="truncate">{material.name}</span>
                <select
                  className={selectClass}
                  aria-label="Stroke style"
                  value={material.stroke.style}
                  onChange={(event) =>
                    props.onOperator('materialUpdate', {
                      objectId: selected.id,
                      materialId: material.id,
                      material: {
                        stroke: { style: event.target.value as typeof material.stroke.style },
                      },
                    })
                  }
                >
                  {(['solid', 'texture', 'dots', 'dashes'] as const).map((style) => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </select>
                <select
                  className={selectClass}
                  aria-label="Fill style"
                  value={material.fill.style}
                  onChange={(event) =>
                    props.onOperator('materialUpdate', {
                      objectId: selected.id,
                      materialId: material.id,
                      material: {
                        fill: { style: event.target.value as typeof material.fill.style },
                      },
                    })
                  }
                >
                  {(['solid', 'gradient', 'texture', 'hatch'] as const).map((style) => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['subdivide', 'Subdivide'],
                ['dissolve', 'Dissolve'],
                ['simplify', 'Simplify'],
                ['separate', 'Separate'],
                ['copy', 'Copy'],
                ['paste', 'Paste'],
                ['convertToCurve', 'To curve'],
                ['convertToMesh', 'To mesh'],
              ] as Array<[GreasePencilOperator, string]>
            ).map(([operator, label]) => (
              <Button
                key={operator}
                size="sm"
                variant="outline"
                onClick={() =>
                  props.onOperator(operator, { objectId: selected.id, frame: props.frame })
                }
              >
                {label}
              </Button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
