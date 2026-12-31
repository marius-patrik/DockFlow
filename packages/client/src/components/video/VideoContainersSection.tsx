import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Boxes } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Input } from '@/components/ui/input';
import { classifyContainer } from '@/lib/classify-container';
import { containerPlan } from '@/lib/container-plan';
import { containersCatalogue } from '@/lib/containers-catalogue';
import { imageSequencePlan } from '@/lib/image-sequence-plan';

/**
 * Video slice 37 sidebar section (parity §2): container catalogue with
 * playable/partial/status-only verdicts, a classify + playback-plan
 * readout (ffprobe sniffing wins over extension), and the numbered
 * image-sequence planner.
 */
export function VideoContainersSection({ currentPath }: { currentPath: string }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [probeFormat, setProbeFormat] = useState('');
  const [clientDirect, setClientDirect] = useState(false);
  const [moovAtEnd, setMoovAtEnd] = useState(false);
  const [indexBroken, setIndexBroken] = useState(false);
  const [sequence, setSequence] = useState('frame_0001.png, frame_0002.png, frame_0003.png');
  const [fps, setFps] = useState(24);
  const catalogue = useMemo(() => containersCatalogue(), []);
  const target = name.trim() || currentPath;
  const classification = classifyContainer({ name: target, probeFormat: probeFormat || null });
  const plan = containerPlan({
    name: target,
    probeFormat: probeFormat || null,
    clientDirect,
    moovAtEnd,
    indexBroken,
  });
  const sequencePlan = imageSequencePlan(
    sequence.split(',').map((part) => part.trim()),
    fps,
  );
  const statusLabel = (status: string) =>
    status === 'playable'
      ? t('video.containers.playable')
      : status === 'partial'
        ? t('video.containers.partial')
        : t('video.containers.statusOnly');
  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center justify-between gap-2 text-sm">
      {label}
      <Checkbox checked={checked} onCheckedChange={(e) => onChange(e)} />
    </label>
  );
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Boxes className="size-4" /> {t('video.containers.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.containers.intro')}</p>
      <p className="text-xs text-muted-foreground">
        {t('video.containers.summary', {
          playable: catalogue.playable,
          partial: catalogue.partial,
          statusOnly: catalogue.statusOnly,
        })}
      </p>
      <Input
        value={name}
        placeholder={currentPath || t('video.containers.namePlaceholder')}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('video.containers.name')}
      />
      <Input
        value={probeFormat}
        placeholder={t('video.containers.probePlaceholder')}
        onChange={(e) => setProbeFormat(e.target.value)}
        aria-label={t('video.containers.probe')}
      />
      {toggle(t('video.containers.clientDirect'), clientDirect, setClientDirect)}
      {toggle(t('video.containers.moovAtEnd'), moovAtEnd, setMoovAtEnd)}
      {toggle(t('video.containers.indexBroken'), indexBroken, setIndexBroken)}
      <p className="text-xs text-muted-foreground">
        {t('video.containers.verdict', {
          label: plan.label,
          action: plan.action,
          matchedBy: classification.matchedBy,
        })}
      </p>
      <p className="text-xs text-muted-foreground">{plan.reason}</p>
      {classification.sniffWins ? (
        <p className="text-xs text-muted-foreground">{classification.note}</p>
      ) : null}
      {plan.repairs.map((repair) => (
        <p key={repair} className="text-xs text-muted-foreground">
          {t('video.containers.repair', { repair })}
        </p>
      ))}
      {plan.warnings.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          {warning}
        </p>
      ))}
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.containers.sequenceFps')}
        <NumericInput
          className="w-24"
          min={1}
          max={120}
          step={1}
          unit="fps"
          aria-label={t('video.containers.sequenceFps')}
          value={fps}
          onChange={setFps}
        />
      </div>
      <Input
        value={sequence}
        onChange={(e) => setSequence(e.target.value)}
        aria-label={t('video.containers.sequence')}
      />
      <p className="text-xs text-muted-foreground">
        {sequencePlan.ok
          ? t('video.containers.sequenceOk', {
              pattern: sequencePlan.pattern ?? '',
              frames: sequencePlan.frameCount,
              sec: sequencePlan.durationSec,
              gaps: sequencePlan.gaps.length,
            })
          : sequencePlan.error}
      </p>
      <div className="flex flex-col gap-1">
        {catalogue.containers.map((container) => (
          <p key={container.id} className="text-xs text-muted-foreground">
            {container.label} · {statusLabel(container.status)} — {container.note}
          </p>
        ))}
      </div>
    </section>
  );
}
