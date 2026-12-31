import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { eqPresetName } from '@dockflow/lib/eq-preset-name';
import { Moon, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  type AbLoop,
  EQ_FREQUENCIES,
  EQ_PRESETS,
  type PlaybackPrefs,
  type SleepTimer,
  SPEED_STEPS,
} from '../../functions/music-playback';

interface Props {
  prefs: PlaybackPrefs;
  onPrefs: (prefs: PlaybackPrefs) => void;
  onSeekBy: (deltaSec: number) => void;
  abLoop: AbLoop;
  onAbLoop: () => void;
  sleepTimer: SleepTimer;
  onSleepTimer: (timer: SleepTimer) => void;
  buffering: boolean;
}

export function MusicPlaybackControls({
  prefs,
  onPrefs,
  onSeekBy,
  abLoop,
  onAbLoop,
  sleepTimer,
  onSleepTimer,
  buffering,
}: Props) {
  const { t } = useTranslation();
  const preset = eqPresetName(prefs.eqGains);
  return (
    <div className="mt-2 flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="ghost"
          size="default"
          type="button"
          aria-label={t('music.seekBack')}
          onClick={() => onSeekBy(-10)}
        >
          <RotateCcw className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="default"
          type="button"
          aria-label={t('music.seekForward')}
          onClick={() => onSeekBy(30)}
        >
          <RotateCw className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="default"
          type="button"
          aria-label={t('music.mute')}
          aria-pressed={prefs.muted}
          onClick={() => onPrefs({ ...prefs, muted: !prefs.muted })}
        >
          {prefs.muted || prefs.volume === 0 ? (
            <VolumeX className="size-4" />
          ) : (
            <Volume2 className="size-4" />
          )}
        </Button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={prefs.muted ? 0 : prefs.volume}
          aria-label={t('music.volume')}
          className="w-24"
          onChange={(event) =>
            onPrefs({ ...prefs, volume: Number(event.target.value), muted: false })
          }
        />
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          {t('music.speed')}
          <ChoiceSelect
            value={prefs.speed}
            className="rounded-md border bg-transparent px-1 py-0.5"
            onValueChange={(event) => onPrefs({ ...prefs, speed: Number(event) })}
          >
            {SPEED_STEPS.map((step) => (
              <option key={step} value={step}>
                {step}×
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-pressed={abLoop.aSec != null}
          className={abLoop.aSec != null ? 'text-primary' : 'text-muted-foreground'}
          onClick={onAbLoop}
        >
          A–B{abLoop.bSec != null ? ' ●' : abLoop.aSec != null ? ' …' : ''}
        </Button>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <Moon className="size-4" />
          <ChoiceSelect
            aria-label={t('music.sleepTimer')}
            value={
              sleepTimer == null
                ? 'off'
                : sleepTimer.kind === 'end-of-track'
                  ? 'track'
                  : sleepTimer.kind === 'end-of-context'
                    ? 'context'
                    : String(Math.round((sleepTimer.endsAtMs - Date.now()) / 60_000))
            }
            className="rounded-md border bg-transparent px-1 py-0.5"
            onValueChange={(event) => {
              const value = event;
              if (value === 'off') onSleepTimer(null);
              else if (value === 'track') onSleepTimer({ kind: 'end-of-track' });
              else if (value === 'context') onSleepTimer({ kind: 'end-of-context' });
              else
                onSleepTimer({
                  kind: 'minutes',
                  endsAtMs: Date.now() + Number(value) * 60_000,
                });
            }}
          >
            <option value="off">{t('music.sleepOff')}</option>
            {[5, 15, 30, 45, 60].map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} min
              </option>
            ))}
            <option value="track">{t('music.sleepEndOfTrack')}</option>
            <option value="context">{t('music.sleepEndOfContext')}</option>
          </ChoiceSelect>
        </label>
        {buffering && (
          <span className="text-xs text-muted-foreground">{t('music.buffering')}…</span>
        )}
      </div>
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">
          {t('music.equaliser')} · {preset}
        </summary>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {Object.keys(EQ_PRESETS).map((name) => (
            <Button
              variant="secondary"
              size="sm"
              key={name}
              type="button"
              aria-pressed={preset === name}
              data-highlight-active={preset === name || undefined}
              className={`rounded-md border px-2 py-0.5 text-xs ${preset === name ? 'font-medium' : ''}`}
              onClick={() => onPrefs({ ...prefs, eqGains: [...(EQ_PRESETS[name] ?? [])] })}
            >
              {name}
            </Button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10">
          {EQ_FREQUENCIES.map((frequency, index) => (
            <label
              key={frequency}
              className="flex flex-col items-center gap-1 text-mini text-muted-foreground"
            >
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={prefs.eqGains[index] ?? 0}
                aria-label={`${frequency} Hz`}
                className="h-20 [writing-mode:vertical-lr] [direction:rtl]"
                onChange={(event) => {
                  const eqGains = [...prefs.eqGains];
                  eqGains[index] = Number(event.target.value);
                  onPrefs({ ...prefs, eqGains });
                }}
              />
              {frequency >= 1000 ? `${frequency / 1000}k` : frequency}
            </label>
          ))}
        </div>
      </details>
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">
          {t('music.replayGain')} · {prefs.replayGainMode}
        </summary>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <label className="flex items-center gap-1">
            {t('music.replayGain')}
            <ChoiceSelect
              value={prefs.replayGainMode}
              className="rounded-md border bg-transparent px-1 py-0.5"
              onValueChange={(event) =>
                onPrefs({
                  ...prefs,
                  replayGainMode: event as PlaybackPrefs['replayGainMode'],
                })
              }
            >
              <option value="off">{t('music.replayGainOff')}</option>
              <option value="track">{t('music.replayGainTrack')}</option>
              <option value="album">{t('music.replayGainAlbum')}</option>
            </ChoiceSelect>
          </label>
          {(
            [
              ['preamp', 'preampDb', -12, 12, 1],
              ['bass', 'bassDb', -12, 12, 1],
              ['treble', 'trebleDb', -12, 12, 1],
              ['balance', 'balance', -1, 1, 0.1],
              ['introSkip', 'introSkipSec', 0, 60, 5],
            ] as const
          ).map(([labelKey, field, min, max, step]) => (
            <label key={field} className="flex items-center gap-1">
              {t(`music.${labelKey}`)}
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={prefs[field]}
                aria-label={t(`music.${labelKey}`)}
                className="w-20"
                onChange={(event) => onPrefs({ ...prefs, [field]: Number(event.target.value) })}
              />
              <span>{prefs[field]}</span>
            </label>
          ))}
          <label className="flex items-center gap-1">
            <Checkbox
              checked={prefs.mono}
              onCheckedChange={(event) => onPrefs({ ...prefs, mono: event })}
            />
            {t('music.mono')}
          </label>
          <label className="flex items-center gap-1">
            <Checkbox
              checked={prefs.nightMode}
              onCheckedChange={(event) => onPrefs({ ...prefs, nightMode: event })}
            />
            {t('music.nightMode')}
          </label>
        </div>
      </details>
    </div>
  );
}
