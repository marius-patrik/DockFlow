import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useId, useMemo, useRef, useState } from 'react';
import {
  evaluateGreasePencil,
  GREASE_PENCIL_CATALOGUE,
  type GreasePencilBrush,
  type GreasePencilOperator,
  type GreasePencilOperatorOptions,
  normalizeGreasePencils,
} from '../../functions/grease-pencil';
import type { BlenderSceneDocument, Vec3 } from '../../functions/scene-types';

/** Grease Pencil section (slice 32, §14): preset add, draw pad
 * (pointer capture → server stroke), brushes, layers, materials,
 * keyframes, onion skinning, modifiers/effects. Edits run
 * server-side through blender.greasePencilOperator; the readout is
 * the client echo of the same engine. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (operator: GreasePencilOperator, options?: GreasePencilOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function GreasePencilProperties({ document, onOperator }: Props) {
  const list = useMemo(() => normalizeGreasePencils(structuredClone(document)), [document]);
  const [frame, setFrame] = useState(1);
  const [brush, setBrush] = useState<GreasePencilBrush>('pencil');
  const [radius, setRadius] = useState(0.02);
  const [strength, setStrength] = useState(0.8);
  const [fillThreshold, setFillThreshold] = useState(0);
  const [fillLeakage, setFillLeakage] = useState(0);
  const [texturePattern, setTexturePattern] = useState<string>('checker');
  const [textureScale, setTextureScale] = useState(4);
  const [textureOpacity, setTextureOpacity] = useState(1);
  const radiusId = useId();
  const strengthId = useId();
  const [modifierType, setModifierType] = useState<string>('mirror');
  const [effectType, setEffectType] = useState<string>('blur');
  const drawing = useRef<Vec3[]>([]);
  const gp = list[0];
  const evaluation = useMemo(() => {
    if (!gp) return null;
    try {
      return evaluateGreasePencil(structuredClone(document), frame, gp.id);
    } catch (error) {
      ignoreCaughtError(
        'evaluate grease pencil drawing',
        error,
        'an unevaluable drawing reads as no preview',
      );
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
            {evaluation
              ? `, ${evaluation.layers.reduce(
                  (sum, layer) => sum + layer.strokes.filter((stroke) => stroke.texture).length,
                  0,
                )} textured`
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
                  ...(brush === 'texture' || brush === 'textureFill'
                    ? {
                        brushSettings: {
                          texture: {
                            pattern: texturePattern as never,
                            scale: textureScale,
                            opacity: textureOpacity,
                            strength,
                          },
                        },
                      }
                    : {}),
                });
              }
              drawing.current = [];
            }}
          />
          <div className="grid grid-cols-3 gap-1">
            <label className="block text-xs text-muted-foreground">
              Brush
              <ChoiceSelect
                className={selectClass}
                value={brush}
                onValueChange={(event) => setBrush(event as GreasePencilBrush)}
              >
                {GREASE_PENCIL_CATALOGUE.brushes.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label htmlFor={radiusId} className="block text-xs text-muted-foreground">
              Radius
              <NumericInput
                id={radiusId}
                step={0.001}
                min={0.001}
                className={selectClass}
                value={radius}
                onChange={setRadius}
              />
            </label>
            <label htmlFor={strengthId} className="block text-xs text-muted-foreground">
              Strength
              <NumericInput
                id={strengthId}
                step={0.1}
                min={0}
                max={1}
                className={selectClass}
                value={strength}
                onChange={setStrength}
              />
            </label>
          </div>
          <GreasePencilFillTextureControls
            textured={brush === 'texture' || brush === 'textureFill'}
            texturePattern={texturePattern}
            setTexturePattern={setTexturePattern}
            textureScale={textureScale}
            setTextureScale={setTextureScale}
            textureOpacity={textureOpacity}
            setTextureOpacity={setTextureOpacity}
            fillThreshold={fillThreshold}
            setFillThreshold={setFillThreshold}
            fillLeakage={fillLeakage}
            setFillLeakage={setFillLeakage}
            onFillCentre={() =>
              onOperator('fillRegion', {
                greasePencilId: gp.id,
                frame,
                position: [0, 0, 0],
                strength,
                fill: { threshold: fillThreshold, leakageFix: fillLeakage },
              })
            }
          />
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
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="min-w-0 flex-1 truncate text-start"
                  onClick={() =>
                    onOperator('setActiveLayer', { greasePencilId: gp.id, layerId: layer.id })
                  }
                >
                  {layer.id === gp.activeLayerId ? '● ' : ''}
                  {layer.name} ({layer.keyframes.length} keys)
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onOperator('updateLayer', {
                      greasePencilId: gp.id,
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
              <ChoiceSelect
                className={selectClass}
                value={modifierType}
                onValueChange={(event) => setModifierType(event)}
              >
                {GREASE_PENCIL_CATALOGUE.modifiers.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className="block text-xs text-muted-foreground">
              Effect
              <ChoiceSelect
                className={selectClass}
                value={effectType}
                onValueChange={(event) => setEffectType(event)}
              >
                {GREASE_PENCIL_CATALOGUE.effects.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </ChoiceSelect>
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
  );
}

interface FillTextureControlsProps {
  textured: boolean;
  texturePattern: string;
  setTexturePattern: (value: string) => void;
  textureScale: number;
  setTextureScale: (value: number) => void;
  textureOpacity: number;
  setTextureOpacity: (value: number) => void;
  fillThreshold: number;
  setFillThreshold: (value: number) => void;
  fillLeakage: number;
  setFillLeakage: (value: number) => void;
  onFillCentre: () => void;
}

/** Texture-brush and raster-fill controls for the Grease Pencil section. */
function GreasePencilFillTextureControls(props: FillTextureControlsProps) {
  const scaleId = useId();
  const opacityId = useId();
  const thresholdId = useId();
  const leakageId = useId();
  const numeric = (
    id: string,
    label: string,
    value: number,
    onChange: (value: number) => void,
    step: number,
    max?: number,
  ) => (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        step={step}
        min={0}
        max={max}
        className={selectClass}
        value={value}
        onChange={onChange}
      />
    </label>
  );
  return (
    <>
      {props.textured && (
        <div className="grid grid-cols-3 gap-1">
          <label className="block text-xs text-muted-foreground">
            Texture
            <ChoiceSelect
              className={selectClass}
              value={props.texturePattern}
              onValueChange={props.setTexturePattern}
            >
              {GREASE_PENCIL_CATALOGUE.texturePatterns.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          {numeric(scaleId, 'Tex scale', props.textureScale, props.setTextureScale, 0.5)}
          {numeric(opacityId, 'Tex opacity', props.textureOpacity, props.setTextureOpacity, 0.1, 1)}
        </div>
      )}
      <div className="grid grid-cols-3 items-end gap-1">
        {numeric(thresholdId, 'Fill threshold', props.fillThreshold, props.setFillThreshold, 0.05)}
        {numeric(leakageId, 'Fill leakage', props.fillLeakage, props.setFillLeakage, 0.05)}
        <Button size="sm" variant="outline" onClick={props.onFillCentre}>
          Fill centre
        </Button>
      </div>
    </>
  );
}
