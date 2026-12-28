import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import {
  continuityReport,
  PATCH_EDGE_CONDITIONS,
  RULED_DIRECTION_TYPES,
  resolveSurface,
  SURFACE_EXTENSION_TYPES,
  SURFACE_KEEPS,
  SURFACE_PLANES,
  surfaceBrowser,
  zebraPlan,
} from '@/lib/cad/surface';
import type {
  CadDesign,
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
} from '@/lib/cad-types';

/**
 * Surface modelling sidebar section (Fusion parity §5, slice 32):
 * sweep with guide rails, guide-point patch, ruled surface, trim /
 * extend / split, surface fillet/chamfer, continuity + zebra
 * readouts, surface-body browser. Engine mirrors cad.surface.*.
 */
export function SurfaceSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [railScale, setRailScale] = useState(1.5);
  const [edgeCondition, setEdgeCondition] = useState<CadPatchEdgeCondition>('tangent');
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
  const browser = surfaceBrowser(design.features as Array<Record<string, unknown>>);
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
            onChange={(e) => setEdgeCondition(e.target.value as CadPatchEdgeCondition)}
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
