import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { continuityReport } from '@/lib/cad/continuity-report';
import { resolveExtend } from '@/lib/cad/resolve-extend';
import { resolvePatch } from '@/lib/cad/resolve-patch';
import { resolveRuled } from '@/lib/cad/resolve-ruled';
import { resolveSurface } from '@/lib/cad/resolve-surface';
import { resolveSweepSurface } from '@/lib/cad/resolve-sweep-surface';
import { resolveTrim } from '@/lib/cad/resolve-trim';
import {
  PATCH_EDGE_CONDITIONS,
  RULED_DIRECTION_TYPES,
  SURFACE_EXTENSION_TYPES,
  SURFACE_KEEPS,
  SURFACE_PLANES,
} from '@/lib/cad/surface';
import { surfaceBrowser } from '@/lib/cad/surface-browser';
import {
  EDGE_CONDITIONS,
  EXTEND_EDGES,
  EXTEND_TYPES,
  SURFACE_KINDS,
  RULED_DIRECTION_TYPES as SURFACES_RULED_DIRECTION_TYPES,
  SWEEP_ORIENTATIONS,
  TRIM_KEEP_SIDES,
} from '@/lib/cad/surfaces';
import { zebraPlan } from '@/lib/cad/zebra-plan';
import type {
  CadDesign,
  CadExtendEdge,
  CadExtendType,
  CadFeature,
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
  CadTrimKeepSide,
} from '@/lib/cad-types';
import type { CadPatchNamedEdgeCondition } from '@/lib/cad-types/part-01';

type SurfaceSectionProps = {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
};

/**
 * Surface sidebar section (Fusion parity §5, slice 32): the
 * sketch-based surface modelling tools (sweep/patch/ruled/trim/
 * extend/split/fillet/chamfer with continuity + zebra readouts)
 * followed by the boundary-based creation tools (sweep with rails,
 * patch with edge conditions + guides, ruled, trim/untrim, extend).
 * Both engines mirror cad.surface.* server-side.
 */
export function SurfaceSection(props: SurfaceSectionProps) {
  return (
    <>
      <SurfaceModellingSection {...props} />
      <SurfacesCreationSection {...props} />
    </>
  );
}

/**
 * Surface modelling sidebar section (Fusion parity §5, slice 32):
 * sweep with guide rails, guide-point patch, ruled surface, trim /
 * extend / split, surface fillet/chamfer, continuity + zebra
 * readouts, surface-body browser. Engine mirrors cad.surface.*.
 */
function SurfaceModellingSection({ design, onChange }: SurfaceSectionProps) {
  const { t } = useTranslation();
  const [railScale, setRailScale] = useState(1.5);
  const [edgeCondition, setEdgeCondition] = useState<CadPatchNamedEdgeCondition>('tangent');
  const [guideHeight, setGuideHeight] = useState(8);
  const [directionType, setDirectionType] = useState<CadRuledDirectionType>('normal');
  const [plane, setPlane] = useState<(typeof SURFACE_PLANES)[number]>('XY');
  const [offset, setOffset] = useState(0);
  const [keep, setKeep] = useState<CadSurfaceKeep>('positive');
  const [extendDistance, setExtendDistance] = useState(5);
  const [extensionType, setExtensionType] = useState<CadSurfaceExtensionType>('natural');
  const [radius, setRadius] = useState(2);
  const [angle, setAngle] = useState(0.2);

  const sketches = design.features.filter((f) => f.kind === 'sketch');
  const sketchId = sketches[0]?.id ?? '';
  const secondSketchId = sketches[1]?.id ?? sketchId;
  const continuity = continuityReport({ angleDeg: angle, curvatureDelta: 0.005 });
  const zebra = zebraPlan({});
  const browser = surfaceBrowser(design.features.map((entry) => ({ ...entry })));
  const sweep = resolveSurface({
    kind: 'surfaceSweep',
    path: [
      [0, 0, 0],
      [0, 0, 30],
    ],
    railScale,
  });
  const nextId = (kind: string) =>
    `${kind}-${design.features.filter((f) => f.kind === kind).length + 1}-${Date.now().toString(36)}`;
  const append = (feature: CadDesign['features'][number]) =>
    onChange({ ...design, features: [...design.features, feature] });
  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';

  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadSurface.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadSurface.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs" htmlFor="cad-surface-rail">
          {t('cadSurface.railScale')}
          <NumericInput id="cad-surface-rail" value={railScale} min={0} onChange={setRailScale} />
        </label>
        <label className="text-xs">
          {t('cadSurface.edgeCondition')}
          <select
            className={selectClass}
            value={edgeCondition}
            onChange={(e) => setEdgeCondition(e.target.value as CadPatchNamedEdgeCondition)}
          >
            {PATCH_EDGE_CONDITIONS.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurface.edge_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-surface-guide">
          {t('cadSurface.guideHeight')}
          <NumericInput id="cad-surface-guide" value={guideHeight} onChange={setGuideHeight} />
        </label>
        <label className="text-xs">
          {t('cadSurface.directionType')}
          <select
            className={selectClass}
            value={directionType}
            onChange={(e) => setDirectionType(e.target.value as CadRuledDirectionType)}
          >
            {RULED_DIRECTION_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurface.direction_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadSurface.plane')}
          <select
            className={selectClass}
            value={plane}
            onChange={(e) => setPlane(e.target.value as (typeof SURFACE_PLANES)[number])}
          >
            {SURFACE_PLANES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-surface-offset">
          {t('cadSurface.offset')}
          <NumericInput id="cad-surface-offset" value={offset} onChange={setOffset} />
        </label>
        <label className="text-xs">
          {t('cadSurface.keep')}
          <select
            className={selectClass}
            value={keep}
            onChange={(e) => setKeep(e.target.value as CadSurfaceKeep)}
          >
            {SURFACE_KEEPS.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurface.keep_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-surface-extend">
          {t('cadSurface.extendDistance')}
          <NumericInput
            id="cad-surface-extend"
            value={extendDistance}
            onChange={setExtendDistance}
          />
        </label>
        <label className="text-xs">
          {t('cadSurface.extensionType')}
          <select
            className={selectClass}
            value={extensionType}
            onChange={(e) => setExtensionType(e.target.value as CadSurfaceExtensionType)}
          >
            {SURFACE_EXTENSION_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadSurface.extension_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-surface-radius">
          {t('cadSurface.radius')}
          <NumericInput id="cad-surface-radius" value={radius} min={0} onChange={setRadius} />
        </label>
        <label className="text-xs" htmlFor="cad-surface-angle">
          {t('cadSurface.edgeAngle')}
          <NumericInput id="cad-surface-angle" value={angle} min={0} onChange={setAngle} />
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {t('cadSurface.continuity')}: {continuity.grade} — {continuity.verdict} ·{' '}
        {t('cadSurface.zebra')}: {zebra.stripeCount} · {t('cadSurface.bodies')}: {browser.count} (
        {browser.visibleCount} {t('cadSurface.visible')})
        {sweep.warnings.length > 0 && <div>{sweep.warnings.join('; ')}</div>}
        {browser.bodies.length > 0 && (
          <div>
            {browser.bodies.map((b) => `${b.name}${b.visible ? '' : ' (hidden)'}`).join(', ')}
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!sketchId}
          onClick={() =>
            append({
              id: nextId('surfaceSweep'),
              kind: 'surfaceSweep',
              name: t('cadSurface.sweep'),
              sketchId,
              path: [
                [0, 0, 0],
                [0, 0, 30],
              ],
              railScale,
              operation: 'new',
            })
          }
        >
          {t('cadSurface.addSweep')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!sketchId}
          onClick={() =>
            append({
              id: nextId('patch'),
              kind: 'patch',
              name: t('cadSurface.patch'),
              sketchId,
              z: 0,
              edgeCondition,
              guidePoints: [[0, 0, guideHeight]],
              operation: 'new',
            })
          }
        >
          {t('cadSurface.addPatch')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!sketchId}
          onClick={() =>
            append({
              id: nextId('ruledSurface'),
              kind: 'ruledSurface',
              name: t('cadSurface.ruled'),
              sections: [
                { sketchId, z: 0 },
                { sketchId: secondSketchId, z: 20 },
              ],
              directionType,
              operation: 'new',
            })
          }
        >
          {t('cadSurface.addRuled')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('trimSurface'),
              kind: 'trimSurface',
              name: t('cadSurface.trim'),
              plane,
              offset,
              keep,
            })
          }
        >
          {t('cadSurface.addTrim')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('extendSurface'),
              kind: 'extendSurface',
              name: t('cadSurface.extend'),
              distance: extendDistance,
              extensionType,
            })
          }
        >
          {t('cadSurface.addExtend')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('surfaceFillet'),
              kind: 'surfaceFillet',
              name: t('cadSurface.fillet'),
              radius,
            })
          }
        >
          {t('cadSurface.addFillet')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('surfaceChamfer'),
              kind: 'surfaceChamfer',
              name: t('cadSurface.chamfer'),
              distance: radius,
            })
          }
        >
          {t('cadSurface.addChamfer')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('splitSurface'),
              kind: 'splitSurface',
              name: t('cadSurface.split'),
              plane,
              offset,
            })
          }
        >
          {t('cadSurface.addSplit')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Surfaces sidebar section (Fusion parity §5, slice 32): sweep with
 * rails, patch with edge conditions + guides, ruled direction types,
 * trim keep sides, untrim, extend. Readout from the shared engine
 * (cad.surface.* mirrors it server-side).
 */
function SurfacesCreationSection({ design, onChange }: SurfaceSectionProps) {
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
            {SURFACES_RULED_DIRECTION_TYPES.map((v) => (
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
