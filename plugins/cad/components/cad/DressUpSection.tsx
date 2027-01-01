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

import {
  cadActionButtonClass,
  cadActionRowClass,
  cadCheckboxClass,
  cadCheckboxLabelClass,
  cadCheckboxRowClass,
  cadFieldCaptionClass,
  cadFieldClass,
  cadFieldGridClass,
  cadPrimaryActionButtonClass,
  cadReadoutClass,
  cadSectionClass,
  cadSectionHintClass,
  cadSectionTitleClass,
  cadSelectClass,
} from './cad-section-classes';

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

  return (
    <div className={cadSectionClass}>
      <div className={cadSectionTitleClass}>{t('cadDressUp.title')}</div>
      <p className={cadSectionHintClass}>{t('cadDressUp.hint')}</p>
      <div className={cadFieldGridClass}>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadDressUp.filletMode')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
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
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadDressUp.edges')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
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
        <label className={cadFieldClass} htmlFor="cad-fillet-radius">
          <span className={cadFieldCaptionClass}>{t('cadDressUp.radius')}</span>
          <NumericInput id="cad-fillet-radius" value={radius} min={0.1} onChange={setRadius} />
        </label>
        <label className={cadFieldClass} htmlFor="cad-fillet-radius-end">
          <span className={cadFieldCaptionClass}>{t('cadDressUp.radiusEnd')}</span>
          <NumericInput
            id="cad-fillet-radius-end"
            value={radiusEnd}
            min={0.1}
            onChange={setRadiusEnd}
          />
        </label>
        <label className={cadFieldClass} htmlFor="cad-fillet-chord">
          <span className={cadFieldCaptionClass}>{t('cadDressUp.chordLength')}</span>
          <NumericInput
            id="cad-fillet-chord"
            value={chordLength}
            min={0.1}
            onChange={setChordLength}
          />
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadDressUp.faceSet')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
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
        <label className={cadFieldClass} htmlFor="cad-fillet-setback">
          <span className={cadFieldCaptionClass}>{t('cadDressUp.cornerSetback')}</span>
          <NumericInput id="cad-fillet-setback" value={setback} min={0} onChange={setSetback} />
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadDressUp.continuity')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={continuity}
            onValueChange={(e) => setContinuity(e as typeof continuity)}
          >
            <option value="tangent">{t('cadDressUp.tangent')}</option>
            <option value="curvature">{t('cadDressUp.curvature')}</option>
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadDressUp.chamferMode')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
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
        <label className={cadFieldClass} htmlFor="cad-chamfer-distance">
          <span className={cadFieldCaptionClass}>{t('cadDressUp.distance')}</span>
          <NumericInput
            id="cad-chamfer-distance"
            value={distance}
            min={0.1}
            onChange={setDistance}
          />
        </label>
        <label className={cadFieldClass} htmlFor="cad-chamfer-distance2">
          <span className={cadFieldCaptionClass}>{t('cadDressUp.distance2')}</span>
          <NumericInput
            id="cad-chamfer-distance2"
            value={distance2}
            min={0.1}
            onChange={setDistance2}
          />
        </label>
        <label className={cadFieldClass} htmlFor="cad-chamfer-angle">
          <span className={cadFieldCaptionClass}>{t('cadDressUp.angle')}</span>
          <NumericInput id="cad-chamfer-angle" value={angleDeg} min={1} onChange={setAngleDeg} />
        </label>
      </div>
      <div className={cadCheckboxRowClass}>
        <label className={cadCheckboxLabelClass}>
          <Checkbox
            className={cadCheckboxClass}
            checked={tangentChain}
            onCheckedChange={(e) => setTangentChain(e)}
          />
          <span className="min-w-0 break-words">{t('cadDressUp.tangentChain')}</span>
        </label>
        <label className={cadCheckboxLabelClass}>
          <Checkbox
            className={cadCheckboxClass}
            checked={flip}
            onCheckedChange={(e) => setFlip(e)}
          />
          <span className="min-w-0 break-words">{t('cadDressUp.flip')}</span>
        </label>
      </div>
      <div className={cadReadoutClass}>
        R{fillet.radiusAtStart.toFixed(2)} / R{fillet.radiusAtMiddle.toFixed(2)} / R
        {fillet.radiusAtEnd.toFixed(2)} · {chamfer.distance.toFixed(2)}×
        {chamfer.distance2.toFixed(2)} ({chamfer.angleDeg.toFixed(1)}°)
        {[...fillet.warnings, ...chamfer.warnings].length > 0 && (
          <div>{[...fillet.warnings, ...chamfer.warnings].join('; ')}</div>
        )}
      </div>
      <div className={cadActionRowClass}>
        <Button className={cadPrimaryActionButtonClass} onClick={addFillet}>
          {t('cadDressUp.addFillet')}
        </Button>
        <Button className={cadActionButtonClass} variant="outline" onClick={addChamfer}>
          {t('cadDressUp.addChamfer')}
        </Button>
      </div>
    </div>
  );
}
