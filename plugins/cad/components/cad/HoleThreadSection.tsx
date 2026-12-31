import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CadDesign, CadThreadSpec } from '../../functions/cad-types';
import { cadThreadStandard, normalizeCustomisation } from '../../functions/customisation';
import {
  type CadHoleDepthType,
  type CadHoleFit,
  resolveHolePlan,
  THREAD_CATALOGUE,
  THREAD_CLASSES,
  threadCallout,
} from '../../functions/hole-thread';

import {
  cadActionButtonClass,
  cadActionRowClass,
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
 * Hole & thread sidebar section (Fusion parity §4, slice 28):
 * fit/standard/size/class/handedness, depth type, placement mode,
 * cosmetic vs modelled thread with length/offset, live callout and
 * resolved-diameter readout from the shared engine
 * (cad.holeThread.* mirrors it server-side).
 */
export function HoleThreadSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [fit, setFit] = useState<CadHoleFit>('tapped');
  // Initial standard from the threadStandard preference (stock ISO metric).
  const [standard, setStandard] = useState<CadThreadSpec['standard']>(() =>
    cadThreadStandard(normalizeCustomisation(design.customisation).preferences),
  );
  const [size, setSize] = useState('M6');
  const [cls, setCls] = useState('6H');
  const [handedness, setHandedness] = useState<'right' | 'left'>('right');
  const [depthType, setDepthType] = useState<CadHoleDepthType>('distance');
  const [depth, setDepth] = useState(10);
  const [placement, setPlacement] = useState<'face' | 'sketch' | 'concentric'>('face');
  const [mode, setMode] = useState<'cosmetic' | 'modelled'>('modelled');
  const [lengthType, setLengthType] = useState<'full' | 'partial'>('partial');
  const [length, setLength] = useState(8);
  const [offset, setOffset] = useState(0);

  const spec: CadThreadSpec = {
    standard,
    size,
    class: cls || undefined,
    handedness,
    modelled: mode === 'modelled',
  };
  const plan = resolveHolePlan({
    position: [0, 0],
    diameter: 6,
    depth,
    fit,
    thread: spec,
    depthType,
    placements:
      placement === 'sketch'
        ? [
            [15, 0],
            [-15, 0],
          ]
        : undefined,
    concentric: placement === 'concentric' ? { centre: [0, 0], radius: 15, count: 4 } : undefined,
  });
  const nextId = (kind: string) =>
    `${kind}-${design.features.filter((f) => f.kind === kind).length + 1}-${Date.now().toString(36)}`;

  const addHole = () =>
    onChange({
      ...design,
      features: [
        ...design.features,
        {
          id: nextId('hole'),
          kind: 'hole',
          name: `${t('cadHoleThread.hole')} ${threadCallout(spec)}`,
          position: [0, 0],
          diameter: plan.diameter,
          depth,
          holeType: 'simple',
          fit,
          thread: spec,
          depthType,
          placements:
            placement === 'sketch'
              ? [
                  [15, 0],
                  [-15, 0],
                ]
              : undefined,
          concentric:
            placement === 'concentric'
              ? { centre: [0, 0] as [number, number], radius: 15, count: 4 }
              : undefined,
        },
      ],
    });
  const addThread = () =>
    onChange({
      ...design,
      features: [
        ...design.features,
        {
          id: nextId('thread'),
          kind: 'thread',
          name: `${t('cadHoleThread.thread')} ${threadCallout(spec)}`,
          position: [0, 0],
          mode,
          internal: true,
          thread: spec,
          lengthType,
          length: lengthType === 'partial' ? length : undefined,
          offset,
        },
      ],
    });

  return (
    <div className={cadSectionClass}>
      <div className={cadSectionTitleClass}>{t('cadHoleThread.title')}</div>
      <p className={cadSectionHintClass}>{t('cadHoleThread.hint')}</p>
      <div className={cadFieldGridClass}>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.fit')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={fit}
            onValueChange={(e) => setFit(e as CadHoleFit)}
          >
            {(['none', 'clearance', 'tapped', 'threaded'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`cadHoleThread.fit_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.standard')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={standard}
            onValueChange={(e) => {
              const next = e as CadThreadSpec['standard'];
              setStandard(next);
              setSize(THREAD_CATALOGUE[next][0]?.size ?? 'M6');
              setCls(THREAD_CLASSES[next][0] ?? '');
            }}
          >
            {(Object.keys(THREAD_CATALOGUE) as CadThreadSpec['standard'][]).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.size')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={size}
            onValueChange={(e) => setSize(e)}
          >
            {THREAD_CATALOGUE[standard].map((s) => (
              <option key={s.size} value={s.size}>
                {s.size}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.class')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={cls}
            onValueChange={(e) => setCls(e)}
          >
            {THREAD_CLASSES[standard].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.handedness')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={handedness}
            onValueChange={(e) => setHandedness(e as 'right' | 'left')}
          >
            <option value="right">{t('cadHoleThread.rightHand')}</option>
            <option value="left">{t('cadHoleThread.leftHand')}</option>
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.depthType')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={depthType}
            onValueChange={(e) => setDepthType(e as CadHoleDepthType)}
          >
            {(['distance', 'through-all', 'to-object'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`cadHoleThread.depth_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.placement')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={placement}
            onValueChange={(e) => setPlacement(e as typeof placement)}
          >
            {(['face', 'sketch', 'concentric'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`cadHoleThread.placement_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.mode')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={mode}
            onValueChange={(e) => setMode(e as typeof mode)}
          >
            <option value="cosmetic">{t('cadHoleThread.cosmetic')}</option>
            <option value="modelled">{t('cadHoleThread.modelled')}</option>
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass}>
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.lengthType')}</span>
          <ChoiceSelect
            className={cadSelectClass}
            size="default"
            value={lengthType}
            onValueChange={(e) => setLengthType(e as typeof lengthType)}
          >
            <option value="full">{t('cadHoleThread.fullLength')}</option>
            <option value="partial">{t('cadHoleThread.partialLength')}</option>
          </ChoiceSelect>
        </label>
        <label className={cadFieldClass} htmlFor="cad-hole-depth">
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.depth')}</span>
          <NumericInput id="cad-hole-depth" value={depth} min={0.1} onChange={setDepth} />
        </label>
        <label className={cadFieldClass} htmlFor="cad-thread-length">
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.length')}</span>
          <NumericInput id="cad-thread-length" value={length} min={0.1} onChange={setLength} />
        </label>
        <label className={cadFieldClass} htmlFor="cad-thread-offset">
          <span className={cadFieldCaptionClass}>{t('cadHoleThread.offset')}</span>
          <NumericInput id="cad-thread-offset" value={offset} min={0} onChange={setOffset} />
        </label>
      </div>
      <div className={cadReadoutClass}>
        {threadCallout(spec, { depth })} · ⌀{plan.diameter} · {plan.centres.length}{' '}
        {t('cadHoleThread.centres')}
        {plan.warnings.length > 0 && <div>{plan.warnings.join('; ')}</div>}
      </div>
      <div className={cadActionRowClass}>
        <Button className={cadPrimaryActionButtonClass} onClick={addHole}>
          {t('cadHoleThread.addHole')}
        </Button>
        <Button className={cadActionButtonClass} variant="outline" onClick={addThread}>
          {t('cadHoleThread.addThread')}
        </Button>
      </div>
    </div>
  );
}
