import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  evaluateGreasePencil,
  GREASE_PENCIL_CATALOGUE,
  type GreasePencilBrush,
  type GreasePencilOperator,
  type GreasePencilOperatorOptions,
  normalizeGreasePencils,
} from '@/lib/blender/grease-pencil';
import type { BlenderSceneDocument, Vec3 } from '@/lib/blender/scene-types';

/** Grease Pencil section (slice 32, §14): preset add, draw pad
 * (pointer capture → server stroke), brushes, layers, materials,
 * keyframes, onion skinning, modifiers/effects. Edits run
 * server-side through blender.greasePencilOperator; the readout is
 * the client echo of the same engine. */
interface Props {
  document: BlenderSceneDocument;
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

export function GreasePencilProperties({ document, onOperator }: Props) {
  const list = useMemo(() => normalizeGreasePencils(structuredClone(document)), [document]);
  const [frame, setFrame] = useState(1);
  const [brush, setBrush] = useState<GreasePencilBrush>('pencil');
  const [radius, setRadius] = useState(0.02);
  const [strength, setStrength] = useState(0.8);
  const [modifierType, setModifierType] = useState<string>('mirror');
  const [effectType, setEffectType] = useState<string>('blur');
  const drawing = useRef<Vec3[]>([]);
  const gp = list[0];
  const evaluation = useMemo(() => {
    if (!gp) return null;
    try {
      return evaluateGreasePencil(structuredClone(document), frame, gp.id);
    } catch {
      return null;
    }
  }, [document, frame, gp]);

  const padPosition = (event: React.PointerEvent<HTMLDivElement>): Vec3 => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * 4 - 2,
      2 - ((event.clientY - rect.top) / rect.height) * 4,
      0,
    ];
  };

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Grease Pencil</p>
      <div className="flex flex-wrap gap-1">
        {GREASE_PENCIL_CATALOGUE.presets.map((preset) => (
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
            onClick={() => onOperator('addObject', { preset, frame })}
          >
            Add {preset}
          </Button>
        ))}
      </div>
      {gp && (
        <>
          <p className="text-xs text-muted-foreground">
            {gp.name}: {gp.layers.length} layers, {gp.materials.length} materials,{' '}
            {evaluation?.strokeCount ?? 0} strokes / {evaluation?.pointCount ?? 0} points at frame{' '}
            {frame}
            {evaluation && evaluation.ghosts.length > 0
              ? `, ${evaluation.ghosts.length} onion ghosts`
              : ''}
          </p>
          <div
            role="application"
            aria-label="Grease pencil draw pad"
            className="h-36 w-full touch-none rounded-md border border-input bg-background"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drawing.current = [padPosition(event)];
            }}
            onPointerMove={(event) => {
              if (drawing.current.length > 0) drawing.current.push(padPosition(event));
            }}
            onPointerUp={() => {
              if (drawing.current.length > 1) {
                onOperator('drawStroke', {
                  greasePencilId: gp.id,
                  frame,
                  brush,
                  positions: drawing.current,
                  radius,
                  strength,
                });
              }
              drawing.current = [];
            }}
          />
          <div className="grid grid-cols-3 gap-1">
            <label className="block text-xs text-muted-foreground">
              Brush
              <select
                className={selectClass}
                value={brush}
                onChange={(event) => setBrush(event.target.value as GreasePencilBrush)}
              >
                {GREASE_PENCIL_CATALOGUE.brushes.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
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
            <label className="block text-xs text-muted-foreground">
              Radius
              <input
                type="number"
                step="0.01"
                min="0.001"
                className={selectClass}
                value={radius}
                onChange={(event) => setRadius(Number(event.target.value) || 0.02)}
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              Strength
              <input
                type="number"
                step="0.1"
                min="0"
                max="1"
                className={selectClass}
                value={strength}
                onChange={(event) => setStrength(Number(event.target.value) || 0)}
              />
            </label>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-xs text-muted-foreground">Frame {frame}</span>
            <input
              type="range"
              className="flex-1"
              aria-label="Grease pencil frame"
              min={1}
              max={250}
              value={frame}
              onChange={(event) => setFrame(Number(event.target.value))}
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('insertKeyframe', { greasePencilId: gp.id, frame })}
            >
              Insert keyframe
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator('insertKeyframe', { greasePencilId: gp.id, frame, blank: true })
              }
            >
              Blank keyframe
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator('duplicateKeyframe', {
                  greasePencilId: gp.id,
                  frame,
                  amount: frame + 10,
                })
              }
            >
              Duplicate +10
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator('updateSettings', {
                  greasePencilId: gp.id,
                  onionSkinning: { enabled: !gp.onionSkinning.enabled },
                })
              }
            >
              Onion {gp.onionSkinning.enabled ? 'on' : 'off'}
            </Button>
          </div>
          <div className="space-y-1">
            {gp.layers.map((layer) => (
              <div key={layer.id} className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left"
                  onClick={() =>
                    onOperator('setActiveLayer', { greasePencilId: gp.id, layerId: layer.id })
                  }
                >
                  {layer.id === gp.activeLayerId ? '● ' : ''}
                  {layer.name} ({layer.keyframes.length} keys)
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
                    onOperator('updateLayer', {
                      greasePencilId: gp.id,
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
                    onOperator('updateLayer', {
                      greasePencilId: gp.id,
                      layerId: layer.id,
                      layer: { lock: !layer.lock },
                    })
                  }
                >
                  {layer.lock ? 'Unlock' : 'Lock'}
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('addLayer', { greasePencilId: gp.id, frame })}
            >
              Add layer
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            {gp.materials.map((material) => (
              <Button
                key={material.id}
                size="sm"
                variant={material.id === gp.activeMaterialId ? 'default' : 'outline'}
                onClick={() =>
                  onOperator('setActiveMaterial', {
                    greasePencilId: gp.id,
                    materialId: material.id,
                  })
                }
              >
                {material.name}
              </Button>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('addMaterial', { greasePencilId: gp.id })}
            >
              Add material
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <label className="block text-xs text-muted-foreground">
              Modifier
              <select
                className={selectClass}
                value={modifierType}
                onChange={(event) => setModifierType(event.target.value)}
              >
                {GREASE_PENCIL_CATALOGUE.modifiers.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-muted-foreground">
              Effect
              <select
                className={selectClass}
                value={effectType}
                onChange={(event) => setEffectType(event.target.value)}
              >
                {GREASE_PENCIL_CATALOGUE.effects.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator('addModifier', {
                  greasePencilId: gp.id,
                  frame,
                  modifierType: modifierType as never,
                })
              }
            >
              Add modifier ({gp.modifiers.length})
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator('addEffect', {
                  greasePencilId: gp.id,
                  frame,
                  effectType: effectType as never,
                })
              }
            >
              Add effect ({gp.effects.length})
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('exportSvg', { greasePencilId: gp.id, frame })}
            >
              Export SVG
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('convertToMesh', { greasePencilId: gp.id, frame })}
            >
              Convert to mesh
            </Button>
          </div>
          {evaluation?.warnings.map((warning) => (
            <p key={warning} className="text-xs text-muted-foreground">
              {warning}
            </p>
          ))}
        </>
      )}
    </div>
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
