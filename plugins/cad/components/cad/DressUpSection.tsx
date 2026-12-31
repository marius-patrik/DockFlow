import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  CadChamferMode,
  CadDesign,
  CadEdgeSelector,
  CadFaceSet,
  CadFilletMode,
} from '../../functions/cad-types';
import {
  CHAMFER_MODES,
  FACE_SETS,
  FILLET_MODES,
  resolveChamfer,
  resolveFillet,
} from '../../functions/dress-up';

/**
 * Fillet & chamfer sidebar section (Fusion parity §4, slice 29):
 * constant/variable/chord/face/full-round fillets with corner
 * setback, tangent chains and continuity; equal/two-distance/
 * distance-angle chamfers with flip. Resolved-law readout from the
 * shared engine (cad.dressUp.* mirrors it server-side).
 */
export function DressUpSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [filletMode, setFilletMode] = useState<CadFilletMode>('variable');
  const [radius, setRadius] = useState(2);
  const [radiusEnd, setRadiusEnd] = useState(4);
  const [chordLength, setChordLength] = useState(3);
  const [faceSet, setFaceSet] = useState<CadFaceSet>('top');
  const [setback, setSetback] = useState(0);
  const [continuity, setContinuity] = useState<'tangent' | 'curvature'>('tangent');
  const [edges, setEdges] = useState<CadEdgeSelector>('vertical');
  const [tangentChain, setTangentChain] = useState(false);
  const [chamferMode, setChamferMode] = useState<CadChamferMode>('distance-angle');
  const [distance, setDistance] = useState(2);
  const [distance2, setDistance2] = useState(3);
  const [angleDeg, setAngleDeg] = useState(30);
  const [flip, setFlip] = useState(false);

  const fillet = resolveFillet({
    radius,
    edges,
    mode: filletMode,
    radiusEnd,
    chordLength,
    faceSet,
    cornerSetback: setback > 0 ? setback / 100 : undefined,
    tangentChain,
    continuity,
  });
  const chamfer = resolveChamfer({
    distance,
    edges,
    mode: chamferMode,
    distance2,
    angleDeg,
    flip,
    tangentChain,
  });
  const nextId = (kind: string) =>
    `${kind}-${design.features.filter((f) => f.kind === kind).length + 1}-${Date.now().toString(36)}`;

  const addFillet = () =>
    onChange({
      ...design,
      features: [
        ...design.features,
        omitUndefined({
          id: nextId('fillet'),
          kind: 'fillet' as const,
          name: `${t('cadDressUp.fillet')} R${fillet.radiusAtStart}→${fillet.radiusAtEnd}`,
          radius,
          edges,
          mode: filletMode,
          radiusEnd: filletMode === 'variable' ? radiusEnd : undefined,
          chordLength: filletMode === 'chord' ? chordLength : undefined,
          faceSet: filletMode === 'face' || filletMode === 'full-round' ? faceSet : undefined,
          cornerSetback: setback > 0 ? setback / 100 : undefined,
          tangentChain: tangentChain || undefined,
          continuity,
        }),
      ],
    });
  const addChamfer = () =>
    onChange({
      ...design,
      features: [
        ...design.features,
        omitUndefined({
          id: nextId('chamfer'),
          kind: 'chamfer' as const,
          name: `${t('cadDressUp.chamfer')} ${chamfer.distance}×${chamfer.distance2.toFixed(2)}`,
          distance,
          distance2: chamferMode === 'two-distance' ? distance2 : undefined,
          edges,
          mode: chamferMode,
          angleDeg: chamferMode === 'distance-angle' ? angleDeg : undefined,
          flip: flip || undefined,
          tangentChain: tangentChain || undefined,
        }),
      ],
    });

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadDressUp.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadDressUp.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">
          {t('cadDressUp.filletMode')}
          <ChoiceSelect
            className={selectClass}
            value={filletMode}
            onValueChange={(e) => setFilletMode(e as CadFilletMode)}
          >
            {FILLET_MODES.map((v) => (
              <option key={v} value={v}>
                {t(`cadDressUp.fillet_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadDressUp.edges')}
          <ChoiceSelect
            className={selectClass}
            value={edges}
            onValueChange={(e) => setEdges(e as CadEdgeSelector)}
          >
            {(['all', 'vertical', 'horizontal'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`cadDressUp.edges_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs" htmlFor="cad-fillet-radius">
          {t('cadDressUp.radius')}
          <NumericInput id="cad-fillet-radius" value={radius} min={0.1} onChange={setRadius} />
        </label>
        <label className="text-xs" htmlFor="cad-fillet-radius-end">
          {t('cadDressUp.radiusEnd')}
          <NumericInput
            id="cad-fillet-radius-end"
            value={radiusEnd}
            min={0.1}
            onChange={setRadiusEnd}
          />
        </label>
        <label className="text-xs" htmlFor="cad-fillet-chord">
          {t('cadDressUp.chordLength')}
          <NumericInput
            id="cad-fillet-chord"
            value={chordLength}
            min={0.1}
            onChange={setChordLength}
          />
        </label>
        <label className="text-xs">
          {t('cadDressUp.faceSet')}
          <ChoiceSelect
            className={selectClass}
            value={faceSet}
            onValueChange={(e) => setFaceSet(e as CadFaceSet)}
          >
            {FACE_SETS.map((v) => (
              <option key={v} value={v}>
                {t(`cadDressUp.face_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs" htmlFor="cad-fillet-setback">
          {t('cadDressUp.cornerSetback')}
          <NumericInput id="cad-fillet-setback" value={setback} min={0} onChange={setSetback} />
        </label>
        <label className="text-xs">
          {t('cadDressUp.continuity')}
          <ChoiceSelect
            className={selectClass}
            value={continuity}
            onValueChange={(e) => setContinuity(e as typeof continuity)}
          >
            <option value="tangent">{t('cadDressUp.tangent')}</option>
            <option value="curvature">{t('cadDressUp.curvature')}</option>
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadDressUp.chamferMode')}
          <ChoiceSelect
            className={selectClass}
            value={chamferMode}
            onValueChange={(e) => setChamferMode(e as CadChamferMode)}
          >
            {CHAMFER_MODES.map((v) => (
              <option key={v} value={v}>
                {t(`cadDressUp.chamfer_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs" htmlFor="cad-chamfer-distance">
          {t('cadDressUp.distance')}
          <NumericInput
            id="cad-chamfer-distance"
            value={distance}
            min={0.1}
            onChange={setDistance}
          />
        </label>
        <label className="text-xs" htmlFor="cad-chamfer-distance2">
          {t('cadDressUp.distance2')}
          <NumericInput
            id="cad-chamfer-distance2"
            value={distance2}
            min={0.1}
            onChange={setDistance2}
          />
        </label>
        <label className="text-xs" htmlFor="cad-chamfer-angle">
          {t('cadDressUp.angle')}
          <NumericInput id="cad-chamfer-angle" value={angleDeg} min={1} onChange={setAngleDeg} />
        </label>
      </div>
      <div className="mt-2 flex gap-4 text-xs">
        <label className="flex items-center gap-1">
          <Checkbox checked={tangentChain} onCheckedChange={(e) => setTangentChain(e)} />
          {t('cadDressUp.tangentChain')}
        </label>
        <label className="flex items-center gap-1">
          <Checkbox checked={flip} onCheckedChange={(e) => setFlip(e)} />
          {t('cadDressUp.flip')}
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        R{fillet.radiusAtStart.toFixed(2)} / R{fillet.radiusAtMiddle.toFixed(2)} / R
        {fillet.radiusAtEnd.toFixed(2)} · {chamfer.distance.toFixed(2)}×
        {chamfer.distance2.toFixed(2)} ({chamfer.angleDeg.toFixed(1)}°)
        {[...fillet.warnings, ...chamfer.warnings].length > 0 && (
          <div>{[...fillet.warnings, ...chamfer.warnings].join('; ')}</div>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={addFillet}>
          {t('cadDressUp.addFillet')}
        </Button>
        <Button size="sm" variant="outline" onClick={addChamfer}>
          {t('cadDressUp.addChamfer')}
        </Button>
      </div>
    </div>
  );
}
