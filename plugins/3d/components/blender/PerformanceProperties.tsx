import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { HonestProgress } from '@dockflow/lib/components/ui/progress';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizePerformance, performanceReadout } from '../../functions/performance';
import type { PerformanceOperatorInput } from '../../functions/performance-operators';
import type { BlenderSceneDocument } from '../../functions/scene-types';

/** Performance section (slice 39, §21): scene statistics, frame
 * budget, simplify/streaming/renderer/collaboration controls, job
 * queue and undo budget. Edits run server-side through
 * blender.performanceOperator. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (input: PerformanceOperatorInput) => void;
}

const selectClass = 'h-8 rounded-md border border-input bg-background px-1 text-xs';
const numberClass = 'h-8 w-20 rounded-md border border-input bg-background px-1 text-xs';

export function PerformanceProperties({ document, onOperator }: Props) {
  const { t } = useTranslation();
  const readout = useMemo(() => performanceReadout(structuredClone(document)), [document]);
  const state = useMemo(() => normalizePerformance(structuredClone(document)), [document]);
  const [jobKind, setJobKind] = useState('render');
  const stats = readout.statistics;
  const budget = readout.frameBudget;
  const set = (key: string, value: string | number | boolean) =>
    onOperator({ operator: 'updateSetting', key, value });
  const toggle = (key: string, value: boolean) => set(key, !value);
  const numberField = (key: string, value: number, label: string, step = 1) => (
    <label
      htmlFor={`performance-${key}`}
      className="flex items-center gap-1 text-xs text-muted-foreground"
    >
      {label}
      <NumericInput
        id={`performance-${key}`}
        className={numberClass}
        step={step}
        value={value}
        aria-label={label}
        onChange={(next) => set(key, next)}
      />
    </label>
  );

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">
        {t('blenderPerformance.title')} · {stats.objects} {t('blenderPerformance.objects')} ·{' '}
        {stats.triangles.toLocaleString(getAccountLocale().locale)}{' '}
        {t('blenderPerformance.triangles')} · {stats.instancedDrawCalls}/{stats.naiveDrawCalls}{' '}
        {t('blenderPerformance.drawCalls')}
      </p>
      <p className="text-xs text-muted-foreground">
        {t('blenderPerformance.frameBudget')}: {budget.estimatedFrameMs} ms / {budget.budgetMs} ms (
        {budget.targetFps} fps) ·{' '}
        {budget.withinBudget
          ? t('blenderPerformance.withinBudget')
          : t('blenderPerformance.overBudget')}{' '}
        · {t('blenderPerformance.hash')} {readout.hash.slice(0, 12)}
      </p>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['simplify.enabled', state.simplify.enabled, 'simplify'],
            ['simplify.cullCameraFrustum', state.simplify.cullCameraFrustum, 'cullFrustum'],
            ['streaming.lodEnabled', state.streaming.lodEnabled, 'lod'],
            ['depsgraph.parallelEvaluation', state.depsgraph.parallelEvaluation, 'parallel'],
            ['undo.deltaUndo', state.undo.deltaUndo, 'deltaUndo'],
            ['save.backgroundSave', state.save.backgroundSave, 'backgroundSave'],
            ['load.progressive', state.load.progressive, 'progressiveLoad'],
            ['load.placeholderBounds', state.load.placeholderBounds, 'placeholderBounds'],
            ['renderer.panelLazyLoad', state.renderer.panelLazyLoad, 'panelLazyLoad'],
            ['collaboration.presenceEnabled', state.collaboration.presenceEnabled, 'presence'],
            [
              'collaboration.remoteSelection',
              state.collaboration.remoteSelection,
              'remoteSelection',
            ],
          ] as const
        ).map(([key, value, label]) => (
          <Button
            key={key}
            size="sm"
            variant={value ? 'default' : 'outline'}
            onClick={() => toggle(key, value)}
          >
            {t(`blenderPerformance.${label}`)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {numberField(
          'frameBudget.targetFps',
          state.frameBudget.targetFps,
          t('blenderPerformance.targetFps'),
        )}
        {numberField(
          'simplify.subdivLevelsViewport',
          state.simplify.subdivLevelsViewport,
          t('blenderPerformance.subdivViewport'),
        )}
        {numberField(
          'simplify.textureSizeLimit',
          state.simplify.textureSizeLimit,
          t('blenderPerformance.textureLimit'),
        )}
        {numberField(
          'depsgraph.workerCount',
          state.depsgraph.workerCount,
          t('blenderPerformance.workers'),
        )}
        {numberField(
          'undo.memoryBudgetMb',
          state.undo.memoryBudgetMb,
          t('blenderPerformance.undoBudgetMb'),
        )}
        {numberField(
          'jobs.maxConcurrent',
          state.jobs.maxConcurrent,
          t('blenderPerformance.maxConcurrent'),
        )}
        {numberField(
          'streaming.chunkSizeKb',
          state.streaming.chunkSizeKb,
          t('blenderPerformance.chunkKb'),
        )}
        {numberField(
          'textureCache.budgetMb',
          state.textureCache.budgetMb,
          t('blenderPerformance.textureCacheMb'),
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <ChoiceSelect
          className={selectClass}
          value={state.streaming.compression}
          aria-label={t('blenderPerformance.compression')}
          onValueChange={(event) => set('streaming.compression', event)}
        >
          <option value="none">{t('blenderPerformance.compressionNone')}</option>
          <option value="gzip">gzip</option>
          <option value="brotli">brotli</option>
        </ChoiceSelect>
        <ChoiceSelect
          className={selectClass}
          value={state.renderer.path}
          aria-label={t('blenderPerformance.renderer')}
          onValueChange={(event) => set('renderer.path', event)}
        >
          <option value="auto">{t('blenderPerformance.rendererAuto')}</option>
          <option value="webgpu">WebGPU</option>
          <option value="webgl2">WebGL2</option>
        </ChoiceSelect>
        <ChoiceSelect
          className={selectClass}
          value={state.textureCache.eviction}
          aria-label={t('blenderPerformance.eviction')}
          onValueChange={(event) => set('textureCache.eviction', event)}
        >
          <option value="lru">LRU</option>
          <option value="lfu">LFU</option>
        </ChoiceSelect>
        <ChoiceSelect
          className={selectClass}
          value={state.collaboration.conflictStrategy}
          aria-label={t('blenderPerformance.conflictStrategy')}
          onValueChange={(event) => set('collaboration.conflictStrategy', event)}
        >
          <option value="lastWriter">{t('blenderPerformance.lastWriter')}</option>
          <option value="actorTiebreak">{t('blenderPerformance.actorTiebreak')}</option>
        </ChoiceSelect>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('blenderPerformance.streaming')}: {(readout.streaming.compressedBytes / 1024).toFixed(1)}{' '}
        KB · {readout.streaming.totalChunks} {t('blenderPerformance.chunks')} ·{' '}
        {t('blenderPerformance.undo')}: {readout.undo.steps} {t('blenderPerformance.steps')} ·{' '}
        {readout.undo.usedMb} / {readout.undo.memoryBudgetMb} MB ·{' '}
        {t('blenderPerformance.textureCache')}:{' '}
        {(readout.textureCache.residentBytes / 1_048_576).toFixed(1)} /{' '}
        {readout.textureCache.budgetMb} MB
      </p>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-1">
          <ChoiceSelect
            className={selectClass}
            value={jobKind}
            aria-label={t('blenderPerformance.jobKind')}
            onValueChange={(event) => setJobKind(event)}
          >
            <option value="simulation">{t('blenderPerformance.jobSimulation')}</option>
            <option value="render">{t('blenderPerformance.jobRender')}</option>
            <option value="bake">{t('blenderPerformance.jobBake')}</option>
          </ChoiceSelect>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOperator({ operator: 'enqueueJob', kind: jobKind })}
          >
            {t('blenderPerformance.enqueueJob')}
          </Button>
          <span className="text-xs text-muted-foreground">
            {readout.jobs.counts.queued} {t('blenderPerformance.queued')} ·{' '}
            {readout.jobs.counts.running} {t('blenderPerformance.running')}
          </span>
        </div>
        {readout.jobs.ordered.slice(0, 8).map((job) => (
          <div key={job.id} className="flex flex-wrap items-center gap-1 text-xs">
            <span className="min-w-40 flex-1">
              <HonestProgress
                fraction={job.progress}
                status={job.status}
                stage={`${job.label} · ${job.kind} · ${job.status}`}
              />
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator({ operator: 'advanceJob', jobId: job.id })}
            >
              {t('blenderPerformance.advanceJob')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator({
                  operator: job.status === 'paused' ? 'resumeJob' : 'pauseJob',
                  jobId: job.id,
                })
              }
            >
              {job.status === 'paused'
                ? t('blenderPerformance.resumeJob')
                : t('blenderPerformance.pauseJob')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator({ operator: 'cancelJob', jobId: job.id })}
            >
              {t('blenderPerformance.cancelJob')}
            </Button>
          </div>
        ))}
      </div>
      {readout.collaboration.presence.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {readout.collaboration.presence
            .map((actor) => `${actor.name} (${actor.selectedObjectIds.length})`)
            .join(' · ')}
        </p>
      )}
    </div>
  );
}
