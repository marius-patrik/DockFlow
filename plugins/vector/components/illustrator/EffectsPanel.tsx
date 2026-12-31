import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useState } from 'react';

import { applyEffectToSelection } from '../../functions/illustrator/apply-effect-to-selection';
import { defaultBlend } from '../../functions/illustrator/default-blend';
import { defaultEnvelope } from '../../functions/illustrator/default-envelope';
import { defaultRepeat } from '../../functions/illustrator/default-repeat';
import {
  defaultEffect,
  EFFECT_CATALOG,
  EFFECT_LABELS,
} from '../../functions/illustrator/effect-catalog';
import { expandAppearance } from '../../functions/illustrator/evaluate';
import { makeBlend } from '../../functions/illustrator/make-blend';
import { makeEnvelope } from '../../functions/illustrator/make-envelope';
import { makeRepeat } from '../../functions/illustrator/make-repeat';
import {
  BLEND_MODES,
  type LiveEffect,
  type LiveEffectKind,
  type VectorDocument,
  type VectorNode,
  WARP_STYLES,
} from '../../functions/illustrator/model';
import { moveEffect } from '../../functions/illustrator/move-effect';
import { releaseEnvelope } from '../../functions/illustrator/release-envelope';
import { removeEffect } from '../../functions/illustrator/remove-effect';
import { reverseBlend } from '../../functions/illustrator/reverse-blend';
import { THREE_D_POSITION_PRESETS } from '../../functions/illustrator/three-d';
import { updateBlend } from '../../functions/illustrator/update-blend';
import { updateEffect } from '../../functions/illustrator/update-effect';
import { updateEnvelope } from '../../functions/illustrator/update-envelope';
import { updateRepeat } from '../../functions/illustrator/update-repeat';
import type { WarpBrushTool } from '../../functions/illustrator/warp-brush';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

const THREE_D_NUMERIC: [string, string, number][] = [
  ['depth', 'Depth', 1],
  ['bevelHeight', 'Bevel height', 1],
  ['perspective', 'Perspective %', 1],
  ['rotationX', 'Rotation X °', 1],
  ['rotationY', 'Rotation Y °', 1],
  ['rotationZ', 'Rotation Z °', 1],
  ['revolveAngle', 'Revolve angle °', 1],
  ['offset', 'Revolve offset', 1],
  ['volume', 'Inflate volume %', 1],
  ['lightingIntensity', 'Lighting intensity %', 5],
  ['lightingAngle', 'Lighting angle °', 5],
  ['lightingElevation', 'Lighting elevation °', 5],
  ['materialRoughness', 'Material roughness %', 5],
  ['materialMetalness', 'Material metalness %', 5],
];
const THREE_D_SELECT: [string, string, string[]][] = [
  ['bevelShape', 'Bevel shape', ['none', 'round', 'angle']],
  ['surface', 'Surface', ['wireframe', 'no-shading', 'diffuse', 'plastic']],
  ['output', 'Output', ['vector', 'raster']],
  ['positionPreset', 'Position preset', ['', ...Object.keys(THREE_D_POSITION_PRESETS)]],
];
const NUMERIC_FIELDS: Partial<Record<LiveEffectKind, [string, string, number][]>> = {
  warp: [
    ['bend', 'Bend %', 1],
    ['horizontal', 'Horizontal %', 1],
    ['vertical', 'Vertical %', 1],
  ],
  'pucker-bloat': [['amount', 'Amount %', 1]],
  roughen: [
    ['size', 'Size', 0.5],
    ['detail', 'Detail', 1],
    ['seed', 'Seed', 1],
  ],
  tweak: [
    ['horizontal', 'Horizontal', 1],
    ['vertical', 'Vertical', 1],
    ['seed', 'Seed', 1],
  ],
  twist: [['angle', 'Angle °', 1]],
  zigzag: [
    ['size', 'Size', 0.5],
    ['ridges', 'Ridges', 1],
  ],
  transform: [
    ['copies', 'Copies', 1],
    ['moveX', 'Move X', 1],
    ['moveY', 'Move Y', 1],
    ['scaleX', 'Scale X %', 1],
    ['scaleY', 'Scale Y %', 1],
    ['rotate', 'Rotate °', 1],
    ['seed', 'Seed', 1],
  ],
  'convert-to-shape': [
    ['width', 'Width', 1],
    ['height', 'Height', 1],
    ['radius', 'Radius', 1],
  ],
  'round-corners': [['radius', 'Radius', 1]],
  'offset-path': [['offset', 'Offset', 0.5]],
  'crop-marks': [
    ['offset', 'Offset', 1],
    ['length', 'Length', 1],
  ],
  'drop-shadow': [
    ['opacity', 'Opacity', 0.05],
    ['offsetX', 'X offset', 0.5],
    ['offsetY', 'Y offset', 0.5],
    ['blur', 'Blur', 0.5],
  ],
  'inner-glow': [
    ['opacity', 'Opacity', 0.05],
    ['blur', 'Blur', 0.5],
  ],
  'outer-glow': [
    ['opacity', 'Opacity', 0.05],
    ['blur', 'Blur', 0.5],
  ],
  feather: [['radius', 'Radius', 0.5]],
  scribble: [
    ['angle', 'Angle °', 1],
    ['overlap', 'Path overlap %', 1],
    ['variation', 'Variation %', 1],
    ['strokeWidth', 'Stroke width', 0.25],
    ['curviness', 'Curviness %', 1],
    ['spacing', 'Spacing', 0.5],
    ['seed', 'Seed', 1],
  ],
  'add-arrowheads': [['scale', 'Scale %', 5]],
  'puppet-warp': [['expansion', 'Expansion', 1]],
  rasterize: [['resolution', 'Resolution ppi', 1]],
  '3d-extrude': THREE_D_NUMERIC,
  '3d-revolve': THREE_D_NUMERIC,
  '3d-inflate': THREE_D_NUMERIC,
  '3d-rotate': THREE_D_NUMERIC,
};

const SELECT_FIELDS: Partial<Record<LiveEffectKind, [string, string, string[]][]>> = {
  warp: [['style', 'Style', WARP_STYLES]],
  roughen: [['points', 'Points', ['smooth', 'corner']]],
  zigzag: [['points', 'Points', ['smooth', 'corner']]],
  'convert-to-shape': [
    ['shape', 'Shape', ['rectangle', 'rounded-rectangle', 'ellipse']],
    ['mode', 'Size', ['absolute', 'relative']],
  ],
  'offset-path': [['join', 'Joins', ['round', 'miter', 'bevel']]],
  'drop-shadow': [['blendMode', 'Mode', BLEND_MODES]],
  'add-arrowheads': [
    ['start', 'Start', ['none', 'triangle', 'circle', 'diamond', 'bar']],
    ['end', 'End', ['none', 'triangle', 'circle', 'diamond', 'bar']],
  ],
  'puppet-warp': [['density', 'Density', ['fewer', 'normal', 'more']]],
  rasterize: [
    ['colorModel', 'Colour model', ['rgb', 'cmyk', 'grayscale', 'bitmap']],
    ['background', 'Background', ['white', 'black', 'transparent']],
    ['antiAlias', 'Anti-alias', ['none', 'art-optimized', 'type-optimized']],
  ],
  '3d-extrude': THREE_D_SELECT,
  '3d-revolve': THREE_D_SELECT,
  '3d-inflate': THREE_D_SELECT,
  '3d-rotate': THREE_D_SELECT,
};

const BOOL_FIELDS: Partial<Record<LiveEffectKind, [string, string][]>> = {
  transform: [
    ['reflectX', 'Reflect X'],
    ['reflectY', 'Reflect Y'],
    ['random', 'Random'],
  ],
  'puppet-warp': [['showMesh', 'Show mesh']],
  '3d-extrude': [['cap', 'Cap']],
  '3d-revolve': [['cap', 'Cap']],
  '3d-inflate': [['cap', 'Cap']],
  '3d-rotate': [['cap', 'Cap']],
};

export interface WarpBrushOptions {
  radius: number;
  strength: number;
}

/** Effects sidebar: live-effect stack, envelope/blend/repeat, warp tools. */
export function EffectsPanel({
  doc,
  selection,
  onDoc,
  onStatus,
  warpTool,
  onWarpTool,
  warpBrush,
  onWarpBrush,
  onActivateTool,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
  warpTool: WarpBrushTool;
  onWarpTool: (tool: WarpBrushTool) => void;
  warpBrush: WarpBrushOptions;
  onWarpBrush: (options: WarpBrushOptions) => void;
  onActivateTool: (tool: 'warp' | 'reshape' | 'blend' | 'puppet') => void;
}) {
  const [addKind, setAddKind] = useState<LiveEffectKind>('warp');
  const [meshPoint, setMeshPoint] = useState(0);
  const selected = selection[0] ?? null;
  const ids = selection.map((node) => node.id);
  const effects = selected?.appearance.effects ?? [];
  const envelopeGroup = selected?.kind === 'group' && selected.envelope ? selected : null;
  const blendGroup = selected?.kind === 'group' && selected.blend ? selected : null;
  const repeatGroup = selected?.kind === 'group' && selected.repeat ? selected : null;

  const patchEffect = (effect: LiveEffect, patch: Record<string, unknown>) => {
    if (!selected) return;
    const preset =
      typeof patch.positionPreset === 'string' && patch.positionPreset
        ? THREE_D_POSITION_PRESETS[patch.positionPreset]
        : undefined;
    onDoc(updateEffect(doc, selected.id, effect.id, preset ? { ...patch, ...preset } : patch));
  };
  const expandSelected = () => {
    if (!selected) return;
    onDoc(expandAppearance(doc, [selected.id]));
    onStatus('Expanded appearance');
  };

  return (
    <div className={panelSection}>
      <h3 className={panelHeading}>Live effects</h3>
      {selected ? (
        <>
          {effects.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No live effects on {selected.name}. Add one below; parameters stay editable.
            </p>
          )}
          {effects.map((effect, index) => (
            <div key={effect.id} className="space-y-1 rounded border p-2">
              <div className="flex items-center justify-between gap-1 text-xs font-medium">
                <span>
                  {EFFECT_LABELS[effect.kind]}
                  {effect.kind === 'warp' ? ` (${effect.style})` : ''}
                </span>
                <span className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label="Toggle effect visibility"
                    onClick={() => patchEffect(effect, { visible: !effect.visible })}
                  >
                    {effect.visible ? '◉' : '○'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label="Move effect up"
                    disabled={index === 0}
                    onClick={() => onDoc(moveEffect(doc, selected.id, effect.id, -1))}
                  >
                    ↑
                  </Button>
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label="Move effect down"
                    disabled={index === effects.length - 1}
                    onClick={() => onDoc(moveEffect(doc, selected.id, effect.id, 1))}
                  >
                    ↓
                  </Button>
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label="Delete effect"
                    onClick={() => onDoc(removeEffect(doc, selected.id, effect.id))}
                  >
                    ✕
                  </Button>
                </span>
              </div>
              {(SELECT_FIELDS[effect.kind] ?? []).map(([key, label, options]) => (
                <Sel
                  key={key}
                  label={label}
                  value={String((effect as Record<string, unknown>)[key] ?? options[0])}
                  options={options.map((option) => [option, option] as [string, string])}
                  onCommit={(value) => patchEffect(effect, { [key]: value })}
                />
              ))}
              {(NUMERIC_FIELDS[effect.kind] ?? []).map(([key, label, step]) => (
                <Num
                  key={key}
                  label={label}
                  step={step}
                  value={Number((effect as Record<string, unknown>)[key] ?? 0)}
                  onCommit={(value) => patchEffect(effect, { [key]: value })}
                />
              ))}
              {(BOOL_FIELDS[effect.kind] ?? []).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{label}</span>
                  <Checkbox
                    checked={Boolean((effect as Record<string, unknown>)[key])}
                    onCheckedChange={(event) => patchEffect(effect, { [key]: event })}
                  />
                </label>
              ))}
              {'color' in effect && (
                <label className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">Colour</span>
                  <Input
                    className="w-20 rounded border bg-transparent px-1 py-0.5 text-end"
                    defaultValue={effect.color}
                    key={effect.color}
                    onBlur={(event) => patchEffect(effect, { color: event.target.value })}
                  />
                </label>
              )}
              {effect.kind === 'puppet-warp' && (
                <p className="text-xs text-muted-foreground">
                  {effect.pins.length} pin(s) — Puppet tool click adds a pin, drag moves it.
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="ms-2 underline"
                    onClick={() => patchEffect(effect, { pins: [] })}
                  >
                    Clear pins
                  </Button>
                </p>
              )}
              {effect.kind === 'svg-filter' && (
                <label className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">Filter</span>
                  <Input
                    className="w-32 rounded border bg-transparent px-1 py-0.5 text-end"
                    defaultValue={effect.name}
                    key={effect.name}
                    onBlur={(event) => patchEffect(effect, { name: event.target.value })}
                  />
                </label>
              )}
              {effect.kind.startsWith('3d-') && (
                <Sel
                  label="Map art symbol"
                  value={String((effect as Record<string, unknown>).mapArtSymbolId ?? '')}
                  options={[
                    ['', 'None'],
                    ...doc.symbols.map((symbol) => [symbol.id, symbol.name] as [string, string]),
                  ]}
                  onCommit={(value) => patchEffect(effect, { mapArtSymbolId: value || undefined })}
                />
              )}
            </div>
          ))}
          <div className="flex items-center gap-2">
            <ChoiceSelect
              aria-label="Effect to add"
              className="min-w-0 flex-1 rounded border bg-transparent px-1 py-1 text-xs"
              value={addKind}
              onValueChange={(event) => setAddKind(event as LiveEffectKind)}
            >
              {EFFECT_CATALOG.map((group) => (
                <optgroup key={group.group} label={group.group}>
                  {group.kinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {EFFECT_LABELS[kind]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </ChoiceSelect>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="rounded border px-2 py-1 text-xs"
              onClick={() => {
                onDoc(applyEffectToSelection(doc, ids, defaultEffect(addKind)));
                onStatus(`Applied ${EFFECT_LABELS[addKind]}`);
              }}
            >
              Apply
            </Button>
          </div>
          {effects.length > 0 && (
            <Button
              variant="plain"
              size="none"
              type="button"
              className="text-xs underline"
              onClick={expandSelected}
            >
              Expand Appearance (bake effects)
            </Button>
          )}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Select artwork to edit live effects.</p>
      )}

      <h3 className={panelHeading}>Envelope Distort</h3>
      {envelopeGroup?.envelope ? (
        <div className="space-y-1">
          <Sel
            label="Make with"
            value={envelopeGroup.envelope.mode}
            options={[
              ['warp', 'Warp'],
              ['mesh', 'Mesh'],
              ['top-object', 'Top Object'],
            ]}
            onCommit={(mode) =>
              onDoc(
                updateEnvelope(doc, envelopeGroup.id, {
                  mode: mode as 'warp' | 'mesh' | 'top-object',
                }),
              )
            }
          />
          <Sel
            label="Warp style"
            value={envelopeGroup.envelope.style}
            options={WARP_STYLES.map((style) => [style, style] as [string, string])}
            onCommit={(style) =>
              onDoc(
                updateEnvelope(doc, envelopeGroup.id, {
                  style: style as (typeof WARP_STYLES)[number],
                }),
              )
            }
          />
          <Num
            label="Bend %"
            value={envelopeGroup.envelope.bend}
            onCommit={(bend) => onDoc(updateEnvelope(doc, envelopeGroup.id, { bend }))}
          />
          <Num
            label="Horizontal %"
            value={envelopeGroup.envelope.horizontal}
            onCommit={(horizontal) => onDoc(updateEnvelope(doc, envelopeGroup.id, { horizontal }))}
          />
          <Num
            label="Vertical %"
            value={envelopeGroup.envelope.vertical}
            onCommit={(vertical) => onDoc(updateEnvelope(doc, envelopeGroup.id, { vertical }))}
          />
          <Num
            label="Mesh rows"
            value={envelopeGroup.envelope.rows}
            onCommit={(rows) =>
              onDoc(
                updateEnvelope(doc, envelopeGroup.id, {
                  rows: Math.max(1, Math.round(rows)),
                  meshPoints: [],
                }),
              )
            }
          />
          <Num
            label="Mesh columns"
            value={envelopeGroup.envelope.columns}
            onCommit={(columns) =>
              onDoc(
                updateEnvelope(doc, envelopeGroup.id, {
                  columns: Math.max(1, Math.round(columns)),
                  meshPoints: [],
                }),
              )
            }
          />
          <Num
            label="Fidelity %"
            value={envelopeGroup.envelope.fidelity}
            onCommit={(fidelity) => onDoc(updateEnvelope(doc, envelopeGroup.id, { fidelity }))}
          />
          {envelopeGroup.envelope.mode === 'mesh' && (
            <>
              <Num
                label="Mesh point #"
                value={meshPoint}
                onCommit={(value) =>
                  setMeshPoint(
                    Math.min(
                      Math.max(0, Math.round(value)),
                      ((envelopeGroup.envelope?.rows ?? 1) + 1) *
                        ((envelopeGroup.envelope?.columns ?? 1) + 1) -
                        1,
                    ),
                  )
                }
              />
              {(['x', 'y'] as const).map((axis) => (
                <Num
                  key={axis}
                  label={`Point offset ${axis.toUpperCase()}`}
                  step={0.05}
                  value={envelopeGroup.envelope?.meshPoints[meshPoint]?.[axis] ?? 0}
                  onCommit={(value) => {
                    const meshPoints = [...(envelopeGroup.envelope?.meshPoints ?? [])];
                    meshPoints[meshPoint] = {
                      x: meshPoints[meshPoint]?.x ?? 0,
                      y: meshPoints[meshPoint]?.y ?? 0,
                      [axis]: value,
                    };
                    onDoc(updateEnvelope(doc, envelopeGroup.id, { meshPoints }));
                  }}
                />
              ))}
            </>
          )}
          <div className="flex gap-2 text-xs">
            <Button
              variant="plain"
              size="none"
              type="button"
              className="underline"
              onClick={() => onDoc(releaseEnvelope(doc, [envelopeGroup.id]))}
            >
              Release
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="underline"
              onClick={expandSelected}
            >
              Expand
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Double-click the envelope to edit contents in isolation.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 text-xs">
          {(['warp', 'mesh', 'top-object'] as const).map((mode) => (
            <Button
              variant="plain"
              size="none"
              key={mode}
              type="button"
              className="rounded border px-2 py-1 disabled:opacity-50"
              disabled={selection.length < (mode === 'top-object' ? 2 : 1)}
              onClick={() => onDoc(makeEnvelope(doc, ids, defaultEnvelope(mode)))}
            >
              Make with {mode === 'top-object' ? 'Top Object' : mode === 'warp' ? 'Warp' : 'Mesh'}
            </Button>
          ))}
        </div>
      )}

      <h3 className={panelHeading}>Blend</h3>
      {blendGroup?.blend ? (
        <div className="space-y-1">
          <Sel
            label="Spacing"
            value={blendGroup.blend.spacing}
            options={[
              ['smooth-color', 'Smooth Colour'],
              ['specified-steps', 'Specified Steps'],
              ['specified-distance', 'Specified Distance'],
            ]}
            onCommit={(spacing) =>
              onDoc(
                updateBlend(doc, blendGroup.id, {
                  spacing: spacing as 'smooth-color' | 'specified-steps' | 'specified-distance',
                }),
              )
            }
          />
          <Num
            label="Steps"
            value={blendGroup.blend.steps}
            onCommit={(steps) =>
              onDoc(updateBlend(doc, blendGroup.id, { steps: Math.max(0, Math.round(steps)) }))
            }
          />
          <Num
            label="Distance"
            value={blendGroup.blend.distance}
            onCommit={(distance) => onDoc(updateBlend(doc, blendGroup.id, { distance }))}
          />
          <Sel
            label="Orientation"
            value={blendGroup.blend.orientation}
            options={[
              ['page', 'Align to Page'],
              ['path', 'Align to Path'],
            ]}
            onCommit={(orientation) =>
              onDoc(
                updateBlend(doc, blendGroup.id, { orientation: orientation as 'page' | 'path' }),
              )
            }
          />
          <div className="flex flex-wrap gap-2 text-xs">
            <Button
              variant="plain"
              size="none"
              type="button"
              className="underline"
              onClick={() => onDoc(reverseBlend(doc, blendGroup.id, 'spine'))}
            >
              Reverse Spine
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="underline"
              onClick={() => onDoc(reverseBlend(doc, blendGroup.id, 'front-to-back'))}
            >
              Reverse Front to Back
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="underline"
              onClick={expandSelected}
            >
              Expand
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded border px-2 py-1 text-xs disabled:opacity-50"
          disabled={selection.length < 2}
          onClick={() => onDoc(makeBlend(doc, ids, defaultBlend()))}
        >
          Make Blend (2 objects)
        </Button>
      )}

      <h3 className={panelHeading}>Repeat</h3>
      {repeatGroup?.repeat ? (
        <div className="space-y-1">
          <Sel
            label="Mode"
            value={repeatGroup.repeat.mode}
            options={[
              ['radial', 'Radial'],
              ['grid', 'Grid'],
              ['mirror', 'Mirror'],
            ]}
            onCommit={(mode) =>
              onDoc(
                updateRepeat(doc, repeatGroup.id, { mode: mode as 'radial' | 'grid' | 'mirror' }),
              )
            }
          />
          <Num
            label="Count"
            value={repeatGroup.repeat.count}
            onCommit={(count) =>
              onDoc(updateRepeat(doc, repeatGroup.id, { count: Math.max(1, Math.round(count)) }))
            }
          />
          <Num
            label="Radius"
            value={repeatGroup.repeat.radius}
            onCommit={(radius) => onDoc(updateRepeat(doc, repeatGroup.id, { radius }))}
          />
          <Num
            label="Angle °"
            value={repeatGroup.repeat.angle}
            onCommit={(angle) => onDoc(updateRepeat(doc, repeatGroup.id, { angle }))}
          />
          <Num
            label="Rows"
            value={repeatGroup.repeat.rows}
            onCommit={(rows) =>
              onDoc(updateRepeat(doc, repeatGroup.id, { rows: Math.max(1, Math.round(rows)) }))
            }
          />
          <Num
            label="Columns"
            value={repeatGroup.repeat.columns}
            onCommit={(columns) =>
              onDoc(
                updateRepeat(doc, repeatGroup.id, { columns: Math.max(1, Math.round(columns)) }),
              )
            }
          />
          <Num
            label="Spacing X"
            value={repeatGroup.repeat.spacingX}
            onCommit={(spacingX) => onDoc(updateRepeat(doc, repeatGroup.id, { spacingX }))}
          />
          <Num
            label="Spacing Y"
            value={repeatGroup.repeat.spacingY}
            onCommit={(spacingY) => onDoc(updateRepeat(doc, repeatGroup.id, { spacingY }))}
          />
          <Num
            label="Mirror offset"
            value={repeatGroup.repeat.mirrorOffset}
            onCommit={(mirrorOffset) => onDoc(updateRepeat(doc, repeatGroup.id, { mirrorOffset }))}
          />
          <Button
            variant="plain"
            size="none"
            type="button"
            className="text-xs underline"
            onClick={expandSelected}
          >
            Expand Repeat
          </Button>
          <p className="text-xs text-muted-foreground">
            Instances stay live: double-click to edit the source artwork.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 text-xs">
          {(['radial', 'grid', 'mirror'] as const).map((mode) => (
            <Button
              variant="plain"
              size="none"
              key={mode}
              type="button"
              className="rounded border px-2 py-1 disabled:opacity-50"
              disabled={selection.length < 1}
              onClick={() => onDoc(makeRepeat(doc, ids, defaultRepeat(mode)))}
            >
              {mode.charAt(0).toUpperCase() + mode.slice(1)} Repeat
            </Button>
          ))}
        </div>
      )}

      <h3 className={panelHeading}>Warp tools</h3>
      <Sel
        label="Brush"
        value={warpTool}
        options={[
          ['warp', 'Warp'],
          ['twirl', 'Twirl'],
          ['pucker', 'Pucker'],
          ['bloat', 'Bloat'],
          ['scallop', 'Scallop'],
          ['crystallize', 'Crystallize'],
          ['wrinkle', 'Wrinkle'],
          ['reshape', 'Reshape'],
        ]}
        onCommit={(tool) => {
          onWarpTool(tool);
          onActivateTool(tool === 'reshape' ? 'reshape' : 'warp');
        }}
      />
      <Num
        label="Brush radius"
        value={warpBrush.radius}
        onCommit={(radius) => onWarpBrush({ ...warpBrush, radius: Math.max(4, radius) })}
      />
      <Num
        label="Intensity"
        step={0.05}
        value={warpBrush.strength}
        onCommit={(strength) =>
          onWarpBrush({ ...warpBrush, strength: Math.min(1, Math.max(0, strength)) })
        }
      />
      <div className="flex flex-wrap gap-2 text-xs">
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded border px-2 py-1"
          onClick={() => onActivateTool('blend')}
        >
          Blend tool (W)
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded border px-2 py-1"
          onClick={() => onActivateTool('puppet')}
        >
          Puppet Warp tool
        </Button>
      </div>

      <h3 className={panelHeading}>Document raster effects</h3>
      <Sel
        label="Resolution"
        value={String(doc.rasterEffectsResolution)}
        options={[
          ['72', '72 ppi'],
          ['150', '150 ppi'],
          ['300', '300 ppi'],
        ]}
        onCommit={(value) => {
          const resolution = Number(value);
          if (resolution !== doc.rasterEffectsResolution) {
            onDoc({ ...doc, rasterEffectsResolution: resolution });
            onStatus(`Raster effects re-render at ${resolution} ppi`);
          }
        }}
      />
      <Num
        label="Custom ppi"
        value={doc.rasterEffectsResolution}
        onCommit={(resolution) => {
          onDoc({ ...doc, rasterEffectsResolution: Math.max(1, Math.round(resolution)) });
          onStatus('Raster effects re-render at the new resolution');
        }}
      />
    </div>
  );
}
