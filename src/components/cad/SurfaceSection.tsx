import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import {
  EDGE_CONDITIONS,
  EXTEND_EDGES,
  EXTEND_TYPES,
  RULED_DIRECTION_TYPES,
  resolveExtend,
  resolvePatch,
  resolveRuled,
  resolveSweepSurface,
  resolveTrim,
  SURFACE_KINDS,
  SWEEP_ORIENTATIONS,
  TRIM_KEEP_SIDES,
} from '@/lib/cad/surfaces';
import type {
  CadDesign,
  CadExtendEdge,
  CadExtendType,
  CadFeature,
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadTrimKeepSide,
} from '@/lib/cad-types';

/**
 * Surfaces sidebar section (Fusion parity §5, slice 32): sweep with
 * rails, patch with edge conditions + guides, ruled direction types,
 * trim keep sides, untrim, extend. Readout from the shared engine
 * (cad.surface.* mirrors it server-side).
 */
export function SurfaceSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<(typeof SURFACE_KINDS)[number]>('sweepSurface');
  const [width, setWidth] = useState(40);
  const [depth, setDepth] = useState(30);
  const [height, setHeight] = useState(6);
  const [orientation, setOrientation] = useState<'tangent' | 'fixed'>('tangent');
  const [condition, setCondition] = useState<CadPatchEdgeCondition>('g1');
  const [directionType, setDirectionType] = useState<CadRuledDirectionType>('normal');
  const [keepSide, setKeepSide] = useState<CadTrimKeepSide>('inside');
  const [extendEdge, setExtendEdge] = useState<CadExtendEdge>('east');
  const [extensionType, setExtensionType] = useState<CadExtendType>('natural');
  const [distance, setDistance] = useState(10);

  const boundary: Array<[number, number, number]> = [
    [0, 0, 0],
    [width, 0, 0],
    [width, depth, 0],
    [0, depth, 0],
  ];
  const sweep = resolveSweepSurface({
    profile: [
      [0, 0, 0],
      [width / 2, 0, height],
      [width, 0, 0],
    ],
    path: [
      [0, 0, 0],
      [0, depth, 0],
    ],
    rails: [
      [
        [width, 0, 0],
        [width, depth, height],
      ],
    ],
    orientation,
  });
  const patch = resolvePatch({
    boundary,
    edgeConditions: [condition, condition, condition, condition],
    guidePoints: [[width / 2, depth / 2, height]],
  });
  const ruled = resolveRuled({
    edgeA: [
      [0, 0, 0],
      [width, 0, 0],
    ],
    edgeB: [
      [0, depth, 0],
      [width, depth, 0],
    ],
    directionType,
    direction: [0, 0, 1],
    distance,
  });
  const trim = resolveTrim({
    tool: 'plane',
    keepSide,
    planePoint: [width / 2, 0, 0],
    planeNormal: [1, 0, 0],
  });
  const extend = resolveExtend({ edge: extendEdge, extensionType, distance });
  const warnings = [
    ...sweep.warnings,
    ...patch.warnings,
    ...ruled.warnings,
    ...trim.warnings,
    ...extend.warnings,
  ];
  const lastTrim = [...design.features].reverse().find((f) => f.kind === 'trimSurface');

  const nextId = (featureKind: string) =>
    `${featureKind}-${design.features.filter((f) => f.kind === featureKind).length + 1}-${Date.now().toString(36)}`;

  const buildFeature = (): CadFeature | null => {
    const name = t(`cadSurfaces.kind_${kind}`);
    switch (kind) {
      case 'sweepSurface':
        return {
          id: nextId(kind),
          kind,
          name,
          profile: sweep.profile,
          path: sweep.path,
          rails: sweep.rails,
          orientation,
          operation: 'new',
        };
      case 'patch': {
        const sketch = design.features.find((f) => f.kind === 'sketch');
        return {
          id: nextId(kind),
          kind,
          name,
          sketchId: sketch?.id ?? '',
          z: 0,
          operation: 'new',
          boundary,
          edgeConditions: patch.edgeConditions,
          guidePoints: patch.guidePoints,
        };
      }
      case 'ruledSurface':
        return {
          id: nextId(kind),
          kind,
          name,
          edgeA: ruled.edgeA,
          edgeB: [
            [0, depth, 0],
            [width, depth, 0],
          ],
          directionType,
          direction: [0, 0, 1],
          distance,
          operation: 'new',
        };
      case 'trimSurface':
        return {
          id: nextId(kind),
          kind,
          name,
          tool: 'plane',
          keepSide,
          planePoint: trim.planePoint,
          planeNormal: trim.planeNormal,
        };
      case 'untrimSurface':
        return lastTrim ? { id: nextId(kind), kind, name, targetFeatureId: lastTrim.id } : null;
      case 'extendSurface':
        return {
          id: nextId(kind),
          kind,
          name,
          edge: extendEdge,
          extensionType,
          distance: extend.distance,
        };
      default:
        return null;
    }
  };

  const add = () => {
    const feature = buildFeature();
    if (feature) onChange({ ...design, features: [...design.features, feature] });
  };

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadSurfaces.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadSurfaces.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">
          {t('cadSurfaces.kind')}
          <select
            className={selectClass}
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
          >
            {SURFACE_KINDS.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurfaces.kind_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-surface-width">
          {t('cadSurfaces.width')}
          <NumericInput id="cad-surface-width" value={width} min={1} onChange={setWidth} />
        </label>
        <label className="text-xs" htmlFor="cad-surface-depth">
          {t('cadSurfaces.depth')}
          <NumericInput id="cad-surface-depth" value={depth} min={1} onChange={setDepth} />
        </label>
        <label className="text-xs" htmlFor="cad-surface-height">
          {t('cadSurfaces.height')}
          <NumericInput id="cad-surface-height" value={height} min={0} onChange={setHeight} />
        </label>
        <label className="text-xs">
          {t('cadSurfaces.orientation')}
          <select
            className={selectClass}
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as typeof orientation)}
          >
            {SWEEP_ORIENTATIONS.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurfaces.orientation_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadSurfaces.edgeCondition')}
          <select
            className={selectClass}
            value={condition}
            onChange={(e) => setCondition(e.target.value as CadPatchEdgeCondition)}
          >
            {EDGE_CONDITIONS.map((v) => (
              <option key={v} value={v}>
                {v.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadSurfaces.directionType')}
          <select
            className={selectClass}
            value={directionType}
            onChange={(e) => setDirectionType(e.target.value as CadRuledDirectionType)}
          >
            {RULED_DIRECTION_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurfaces.direction_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadSurfaces.keepSide')}
          <select
            className={selectClass}
            value={keepSide}
            onChange={(e) => setKeepSide(e.target.value as CadTrimKeepSide)}
          >
            {TRIM_KEEP_SIDES.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurfaces.keep_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadSurfaces.extendEdge')}
          <select
            className={selectClass}
            value={extendEdge}
            onChange={(e) => setExtendEdge(e.target.value as CadExtendEdge)}
          >
            {EXTEND_EDGES.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurfaces.edge_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadSurfaces.extensionType')}
          <select
            className={selectClass}
            value={extensionType}
            onChange={(e) => setExtensionType(e.target.value as CadExtendType)}
          >
            {EXTEND_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurfaces.extension_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-surface-distance">
          {t('cadSurfaces.distance')}
          <NumericInput id="cad-surface-distance" value={distance} min={0} onChange={setDistance} />
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {t('cadSurfaces.patchArea')}: {patch.loopArea.toFixed(1)} mm² · {t('cadSurfaces.sections')}:{' '}
        {sweep.sections.length} · {t('cadSurfaces.rulings')}: {ruled.rulings.length}
        {kind === 'untrimSurface' && !lastTrim && <div>{t('cadSurfaces.noTrim')}</div>}
        {warnings.length > 0 && <div>{warnings.join('; ')}</div>}
      </div>
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={add} disabled={kind === 'untrimSurface' && !lastTrim}>
          {t('cadSurfaces.add')}
        </Button>
      </div>
    </div>
  );
}
