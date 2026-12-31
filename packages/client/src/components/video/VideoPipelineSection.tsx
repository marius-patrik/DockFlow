import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { ServerCog } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { decidePipelineKind } from '@/lib/decide-pipeline-kind';
import { VIDEO_PIPELINE_CATALOGUE, VIDEO_WORKER_CAPS } from '@/lib/video-pipeline';

/**
 * Video slice 28 sidebar section (parity §31): server pipeline
 * catalogue, live decision-matrix demo and worker caps readout.
 */
export function VideoPipelineSection() {
  const { t } = useTranslation();
  const [compat, setCompat] = useState({ container: false, video: true, audio: true });
  const decision = decidePipelineKind({ ...compat, burnSubtitle: false, filters: false });
  const toggle = (key: keyof typeof compat) =>
    setCompat((prev) => ({ ...prev, [key]: !prev[key] }));
  return (
    <section aria-label={t('video.pipeline.title')} className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <ServerCog className="size-4" /> {t('video.pipeline.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.pipeline.intro')}</p>
      <div className="space-y-1 text-xs">
        <p className="font-medium text-foreground">{t('video.pipeline.decision')}</p>
        {(['container', 'video', 'audio'] as const).map((key) => (
          <label key={key} className="flex items-center gap-2 text-muted-foreground">
            <Checkbox
              checked={compat[key]}
              onCheckedChange={() => toggle(key)}
              aria-label={t(`video.pipeline.compat.${key}`)}
            />
            {t(`video.pipeline.compat.${key}`)}
          </label>
        ))}
        <p className="text-muted-foreground">
          {t('video.pipeline.verdict')}:{' '}
          <span className="font-medium text-foreground">{decision.kind}</span> — {decision.reason}
        </p>
      </div>
      <div className="space-y-0.5 text-xs">
        <p className="font-medium text-foreground">{t('video.pipeline.workerCaps')}</p>
        {VIDEO_WORKER_CAPS.map((cap) => (
          <p key={cap.kind} className="text-muted-foreground">
            {cap.kind}: {cap.cpuThreads} threads, {Math.round(cap.memoryBytes / 1024 ** 3)} GiB,{' '}
            {Math.round(cap.wallTimeMs / 1000)}s, {Math.round(cap.outputBytes / 1024 ** 3)} GiB out
          </p>
        ))}
      </div>
      {VIDEO_PIPELINE_CATALOGUE.map((entry) => (
        <div key={entry.id} className="space-y-0.5 text-xs">
          <p className="font-medium text-foreground">
            {entry.title}{' '}
            <span className="text-muted-foreground">
              ({t(`video.pipeline.status.${entry.status}`)})
            </span>
          </p>
          <p className="text-muted-foreground">{entry.mechanism}</p>
        </div>
      ))}
    </section>
  );
}
