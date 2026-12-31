import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Gauge } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { effectiveVolume } from '@/lib/effective-volume';
import { liveDvr } from '@/lib/live-dvr';
import { nextQueueItem } from '@/lib/next-queue-item';
import { normalizeOsdStyle } from '@/lib/normalize-osd-style';
import { rendererStatus } from '@/lib/renderer-status';
import { stopPlan } from '@/lib/stop-plan';
import { timelineBookmarks } from '@/lib/timeline-bookmarks';
import type {
  LoopMode,
  OsdPosition,
  StopBehaviour,
  TimelineBookmark,
} from '@/lib/video-playback-depth';

const PREFS_KEY = 'dockflow.video.playbackDepthPrefs';

interface Prefs {
  stopBehaviour: StopBehaviour;
  loop: LoopMode;
  shuffle: boolean;
  masterVolume: number;
  osdEnabled: boolean;
  osdPosition: OsdPosition;
  osdDurationMs: number;
  bookmarks: TimelineBookmark[];
}

const DEFAULTS: Prefs = {
  stopBehaviour: 'keep-position',
  loop: 'off',
  shuffle: false,
  masterVolume: 1,
  osdEnabled: true,
  osdPosition: 'top-left',
  osdDurationMs: 2000,
  bookmarks: [],
};

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(readScopedMirror(PREFS_KEY) ?? '{}') as Partial<Prefs>;
    return { ...DEFAULTS, ...raw, bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [] };
  } catch {
    return DEFAULTS;
  }
}

/**
 * Video slice 36 sidebar section (parity §5/§6): stop behaviour, queue
 * loop/shuffle, master volume, OSD style, renderer status, live-DVR
 * readout and timeline bookmarks. Prefs persisted in localStorage.
 */
export function VideoPlaybackDepthSection({ positionSec }: { positionSec: number }) {
  const { t } = useTranslation();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    writeScopedMirror(PREFS_KEY, JSON.stringify(next));
  };
  const stop = stopPlan(positionSec, prefs.stopBehaviour);
  const volume = effectiveVolume({ panelVolume: 1, masterVolume: prefs.masterVolume });
  const osd = normalizeOsdStyle({
    enabled: prefs.osdEnabled,
    position: prefs.osdPosition,
    durationMs: prefs.osdDurationMs,
  });
  const renderer = rendererStatus({ surface: 'browser' });
  const dvr = useMemo(
    () =>
      liveDvr({
        windowStartSec: Math.max(0, positionSec - 3600),
        liveEdgeSec: positionSec + 120,
        positionSec,
      }),
    [positionSec],
  );
  const next = nextQueueItem({
    length: 10,
    index: 0,
    loop: prefs.loop,
    shuffle: prefs.shuffle,
    seed: 7,
  });
  const bookmarks = timelineBookmarks(prefs.bookmarks, Math.max(positionSec, 1));
  const selectClass = 'h-8 rounded-md border bg-background px-2 text-sm';
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Gauge className="size-4" /> {t('video.playbackDepth.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.playbackDepth.intro')}</p>
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.playbackDepth.stopBehaviour')}
        <ChoiceSelect
          aria-label={t('video.playbackDepth.stopBehaviour')}
          className={selectClass}
          value={prefs.stopBehaviour}
          onValueChange={(e) => update({ stopBehaviour: e as StopBehaviour })}
        >
          <option value="keep-position">{t('video.playbackDepth.stopKeep')}</option>
          <option value="clear-position">{t('video.playbackDepth.stopClear')}</option>
        </ChoiceSelect>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('video.playbackDepth.resumeAt', { sec: Math.round(stop.resumeSec) })}
      </p>
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.playbackDepth.loop')}
        <ChoiceSelect
          aria-label={t('video.playbackDepth.loop')}
          className={selectClass}
          value={prefs.loop}
          onValueChange={(e) => update({ loop: e as LoopMode })}
        >
          <option value="off">{t('video.playbackDepth.loopOff')}</option>
          <option value="one">{t('video.playbackDepth.loopOne')}</option>
          <option value="all">{t('video.playbackDepth.loopAll')}</option>
        </ChoiceSelect>
      </div>
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.playbackDepth.shuffle')}
        <Checkbox
          aria-label={t('video.playbackDepth.shuffle')}
          checked={prefs.shuffle}
          onCheckedChange={(e) => update({ shuffle: e })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {t('video.playbackDepth.nextItem', { index: next.index ?? '—', reason: next.reason })}
      </p>
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.playbackDepth.masterVolume')}
        <NumericInput
          className="w-24"
          min={0}
          max={150}
          step={1}
          unit="%"
          aria-label={t('video.playbackDepth.masterVolume')}
          value={Math.round(prefs.masterVolume * 100)}
          onChange={(percent) => update({ masterVolume: percent / 100 })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {t('video.playbackDepth.effectiveVolume', {
          percent: volume.percent,
          db: volume.decibels ?? '−∞',
        })}
      </p>
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.playbackDepth.osdEnabled')}
        <Checkbox
          aria-label={t('video.playbackDepth.osdEnabled')}
          checked={prefs.osdEnabled}
          onCheckedChange={(e) => update({ osdEnabled: e })}
        />
      </div>
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.playbackDepth.osdPosition')}
        <ChoiceSelect
          aria-label={t('video.playbackDepth.osdPosition')}
          className={selectClass}
          value={prefs.osdPosition}
          onValueChange={(e) => update({ osdPosition: e as OsdPosition })}
        >
          {(['top-left', 'top-center', 'bottom-left', 'bottom-center'] as OsdPosition[]).map(
            (position) => (
              <option key={position} value={position}>
                {position}
              </option>
            ),
          )}
        </ChoiceSelect>
      </div>
      <div className="flex items-center justify-between gap-2 text-sm">
        {t('video.playbackDepth.osdDuration')}
        <NumericInput
          className="w-24"
          min={500}
          max={10000}
          step={250}
          unit="ms"
          aria-label={t('video.playbackDepth.osdDuration')}
          value={prefs.osdDurationMs}
          onChange={(osdDurationMs) => update({ osdDurationMs })}
        />
      </div>
      {osd.enabled ? (
        <p className="text-xs text-muted-foreground">
          {t('video.playbackDepth.osdPreview', {
            position: osd.position,
            ms: osd.durationMs,
          })}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {t('video.playbackDepth.renderer', { label: renderer.label, hw: renderer.hardwareDecode })}
      </p>
      <p className="text-xs text-muted-foreground">
        {dvr.atLiveEdge
          ? t('video.playbackDepth.atLiveEdge')
          : t('video.playbackDepth.behindLive', { sec: Math.round(dvr.behindLiveSec) })}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          update({
            bookmarks: [
              ...prefs.bookmarks,
              { atSec: positionSec, label: `${Math.round(positionSec)}s` },
            ],
          })
        }
      >
        {t('video.playbackDepth.addBookmark')}
      </Button>
      {bookmarks.map((bookmark) => (
        <p key={bookmark.atSec} className="text-xs text-muted-foreground">
          {bookmark.label} · {bookmark.percent}%
        </p>
      ))}
    </section>
  );
}
