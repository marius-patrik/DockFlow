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

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">
        {t('cadHoleThread.title')}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadHoleThread.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">
          {t('cadHoleThread.fit')}
          <ChoiceSelect
            className={selectClass}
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
        <label className="text-xs">
          {t('cadHoleThread.standard')}
          <ChoiceSelect
            className={selectClass}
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
        <label className="text-xs">
          {t('cadHoleThread.size')}
          <ChoiceSelect className={selectClass} value={size} onValueChange={(e) => setSize(e)}>
            {THREAD_CATALOGUE[standard].map((s) => (
              <option key={s.size} value={s.size}>
                {s.size}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadHoleThread.class')}
          <ChoiceSelect className={selectClass} value={cls} onValueChange={(e) => setCls(e)}>
            {THREAD_CLASSES[standard].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadHoleThread.handedness')}
          <ChoiceSelect
            className={selectClass}
            value={handedness}
            onValueChange={(e) => setHandedness(e as 'right' | 'left')}
          >
            <option value="right">{t('cadHoleThread.rightHand')}</option>
            <option value="left">{t('cadHoleThread.leftHand')}</option>
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadHoleThread.depthType')}
          <ChoiceSelect
            className={selectClass}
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
        <label className="text-xs">
          {t('cadHoleThread.placement')}
          <ChoiceSelect
            className={selectClass}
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
        <label className="text-xs">
          {t('cadHoleThread.mode')}
          <ChoiceSelect
            className={selectClass}
            value={mode}
            onValueChange={(e) => setMode(e as typeof mode)}
          >
            <option value="cosmetic">{t('cadHoleThread.cosmetic')}</option>
            <option value="modelled">{t('cadHoleThread.modelled')}</option>
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadHoleThread.lengthType')}
          <ChoiceSelect
            className={selectClass}
            value={lengthType}
            onValueChange={(e) => setLengthType(e as typeof lengthType)}
          >
            <option value="full">{t('cadHoleThread.fullLength')}</option>
            <option value="partial">{t('cadHoleThread.partialLength')}</option>
          </ChoiceSelect>
        </label>
        <label className="text-xs" htmlFor="cad-hole-depth">
          {t('cadHoleThread.depth')}
          <NumericInput id="cad-hole-depth" value={depth} min={0.1} onChange={setDepth} />
        </label>
        <label className="text-xs" htmlFor="cad-thread-length">
          {t('cadHoleThread.length')}
          <NumericInput id="cad-thread-length" value={length} min={0.1} onChange={setLength} />
        </label>
        <label className="text-xs" htmlFor="cad-thread-offset">
          {t('cadHoleThread.offset')}
          <NumericInput id="cad-thread-offset" value={offset} min={0} onChange={setOffset} />
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {threadCallout(spec, { depth })} · ⌀{plan.diameter} · {plan.centres.length}{' '}
        {t('cadHoleThread.centres')}
        {plan.warnings.length > 0 && <div>{plan.warnings.join('; ')}</div>}
      </div>
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={addHole}>
          {t('cadHoleThread.addHole')}
        </Button>
        <Button size="sm" variant="outline" onClick={addThread}>
          {t('cadHoleThread.addThread')}
        </Button>
      </div>
    </div>
  );
}
