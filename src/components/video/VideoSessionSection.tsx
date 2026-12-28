import { History } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  type AudioFocusPolicy,
  exportVideoState,
  importVideoState,
  type SleepMode,
  sleepTimerPlan,
} from '@/lib/video-session';

const PREFS_KEY = 'dockflow.video.sessionPrefs';

interface SessionPrefs {
  focusPolicy: AudioFocusPolicy;
  duckLevel: number;
  sleepMode: SleepMode;
  sleepMinutes: number;
}

function loadPrefs(): SessionPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<SessionPrefs>;
    return {
      focusPolicy: raw.focusPolicy ?? 'pause-others',
      duckLevel: typeof raw.duckLevel === 'number' ? raw.duckLevel : 0.25,
      sleepMode: raw.sleepMode ?? 'minutes',
      sleepMinutes: typeof raw.sleepMinutes === 'number' ? raw.sleepMinutes : 30,
    };
  } catch {
    return { focusPolicy: 'pause-others', duckLevel: 0.25, sleepMode: 'minutes', sleepMinutes: 30 };
  }
}

/**
 * Video slice 34 sidebar section (parity §37): audio-focus policy,
 * ducking level, sleep timer plan and state export/import.
 */
export function VideoSessionSection({ positionSec }: { positionSec: number }) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [prefs, setPrefs] = useState<SessionPrefs>(loadPrefs);
  const [stateJson, setStateJson] = useState('');
  const [importResult, setImportResult] = useState('');
  const update = (patch: Partial<SessionPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  };
  const sleep = useMemo(
    () =>
      sleepTimerPlan({
        mode: prefs.sleepMode,
        minutes: prefs.sleepMinutes,
        positionSec,
      }),
    [prefs.sleepMode, prefs.sleepMinutes, positionSec],
  );
  const selectClass = 'h-8 rounded-md border bg-background px-2 text-sm';
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <History className="size-4" /> {t('video.session.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.session.intro')}</p>
      <label className="flex items-center justify-between gap-2 text-sm">
        {t('video.session.focusPolicy')}
        <select
          className={selectClass}
          value={prefs.focusPolicy}
          onChange={(e) => update({ focusPolicy: e.target.value as AudioFocusPolicy })}
        >
          <option value="pause-others">{t('video.session.pauseOthers')}</option>
          <option value="duck-others">{t('video.session.duckOthers')}</option>
          <option value="allow-all">{t('video.session.allowAll')}</option>
        </select>
      </label>
      <label
        htmlFor="video-session-duck-level"
        className="flex items-center justify-between gap-2 text-sm"
      >
        {t('video.session.duckLevel')}
        <Input
          id="video-session-duck-level"
          htmlFor={`${fieldId}-duck-level`}
          id={`${fieldId}-duck-level`}
          className="w-20"
          type="number"
          min={0}
          max={100}
          value={Math.round(prefs.duckLevel * 100)}
          onChange={(e) => update({ duckLevel: Number(e.target.value) / 100 })}
        />
      </label>
      <label className="flex items-center justify-between gap-2 text-sm">
        {t('video.session.sleepTimer')}
        <select
          className={selectClass}
          value={prefs.sleepMode}
          onChange={(e) => update({ sleepMode: e.target.value as SleepMode })}
        >
          <option value="minutes">{t('video.session.sleepMinutes')}</option>
          <option value="end-of-item">{t('video.session.sleepEndItem')}</option>
          <option value="end-of-chapter">{t('video.session.sleepEndChapter')}</option>
        </select>
      </label>
      {prefs.sleepMode === 'minutes' ? (
        <label
          htmlFor="video-session-sleep-minutes"
          className="flex items-center justify-between gap-2 text-sm"
        >
          {t('video.session.minutes')}
          <Input
            id="video-session-sleep-minutes"
            htmlFor={`${fieldId}-sleep-minutes`}
            id={`${fieldId}-sleep-minutes`}
            className="w-20"
            type="number"
            min={1}
            max={1440}
            value={prefs.sleepMinutes}
            onChange={(e) => update({ sleepMinutes: Number(e.target.value) })}
          />
        </label>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {sleep.fireInSec !== null
          ? t('video.session.sleepFires', { minutes: Math.round(sleep.fireInSec / 60) })
          : sleep.reason}
      </p>
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            setStateJson(
              JSON.stringify(
                exportVideoState({
                  session: { players: [] },
                  preferences: { ...prefs },
                  now: Date.now(),
                }),
                null,
                2,
              ),
            )
          }
        >
          {t('video.session.export')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const result = importVideoState(stateJson);
            setImportResult(
              result.ok
                ? t('video.session.importOk', {
                    players: result.state?.session.players.length ?? 0,
                  })
                : (result.error ?? ''),
            );
          }}
        >
          {t('video.session.import')}
        </Button>
      </div>
      <textarea
        className="min-h-20 rounded-md border bg-background p-2 text-xs"
        value={stateJson}
        onChange={(e) => setStateJson(e.target.value)}
        placeholder={t('video.session.stateJson')}
        aria-label={t('video.session.stateJson')}
      />
      {importResult ? <p className="text-xs text-muted-foreground">{importResult}</p> : null}
    </section>
  );
}
