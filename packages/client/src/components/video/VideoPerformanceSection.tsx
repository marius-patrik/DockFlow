import { useQuery } from '@tanstack/react-query';
import { Gauge } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { assessSamples } from '@/lib/assess-samples';
import { ladderFallback } from '@/lib/ladder-fallback';
import { transcodeCost } from '@/lib/transcode-cost';
import { useTRPC } from '@/lib/trpc';
import { VIDEO_PERFORMANCE_BUDGETS, VIDEO_PERFORMANCE_CATALOGUE } from '@/lib/video-performance';

/**
 * Video slice 26 sidebar section (parity §29): startup/seek budgets
 * with sample assessment, live cache usage vs caps, 4K ladder
 * fallback readout and transcode cost estimate. Decisions come from
 * the shared engine; live facts from `video.performanceStatus`.
 */
export function VideoPerformanceSection({ durationSec }: { durationSec: number }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const status = useQuery(trpc.video.performanceStatus.queryOptions());
  const [samplesText, setSamplesText] = useState('');
  const [realtimeFactor, setRealtimeFactor] = useState('0.5');
  const samples = samplesText
    .split(/[\s,]+/)
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 0);
  const direct = assessSamples('direct', samples);
  const factor = Number(realtimeFactor) || 0;
  const ladder = ladderFallback({ sourceHeight: 2160, codec: 'hevc', realtimeFactor: factor });
  const cost = transcodeCost({
    durationSec: durationSec > 0 ? durationSec : 3600,
    height: ladder.maxHeight ?? 2160,
    realtimeFactor: factor > 0 ? factor : 1,
  });
  const formatMb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return (
    <section aria-label={t('video.performance.title')} className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Gauge className="size-4" /> {t('video.performance.title')}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('video.performance.budgets', {
          direct: VIDEO_PERFORMANCE_BUDGETS.direct,
          remux: VIDEO_PERFORMANCE_BUDGETS.remux,
          transcode: VIDEO_PERFORMANCE_BUDGETS['transcode-first-segment'],
          seek: VIDEO_PERFORMANCE_BUDGETS.seek,
        })}
      </p>
      {status.data ? (
        <p className="text-xs text-muted-foreground">
          {t('video.performance.cacheUsage', {
            used: formatMb(status.data.segmentCacheBytes),
            cap: formatMb(status.data.caps.segmentCacheBytes),
            slots: status.data.caps.encoderSlots,
          })}
        </p>
      ) : null}
      <Input
        value={samplesText}
        onChange={(event) => setSamplesText(event.target.value)}
        placeholder={t('video.performance.samplesPlaceholder')}
        aria-label={t('video.performance.samplesPlaceholder')}
        className="h-7 text-xs"
      />
      {direct.count > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('video.performance.assessment', {
            count: direct.count,
            p95: direct.p95Ms ?? 0,
            verdict:
              direct.verdict === 'within-budget'
                ? t('video.performance.withinBudget')
                : t('video.performance.overBudget'),
          })}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-2 text-xs">
        {t('video.performance.realtimeFactor')}
        <Input
          value={realtimeFactor}
          onChange={(event) => setRealtimeFactor(event.target.value)}
          aria-label={t('video.performance.realtimeFactor')}
          inputMode="decimal"
          className="h-7 w-20 text-xs"
        />
      </div>
      <p className="text-xs text-muted-foreground">{ladder.reason}</p>
      <p className="text-xs text-muted-foreground">
        {t('video.performance.cost')}: {cost.label}
      </p>
      {VIDEO_PERFORMANCE_CATALOGUE.map((entry) => (
        <p key={entry.line} className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{entry.line}:</span> {entry.mechanism}
        </p>
      ))}
    </section>
  );
}
