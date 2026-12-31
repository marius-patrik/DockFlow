/** Part 2 of 3 — split from ../VideoAudioSection.tsx; entry re-exports all parts. */

import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { useMutation } from '@tanstack/react-query';
import { AudioLines, Volume2 } from 'lucide-react';
import { type RefObject, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { effectiveCompressor } from '@/lib/effective-compressor';
import { effectiveEqBands } from '@/lib/effective-eq-bands';
import { errorReason } from '@/lib/microcopy/error-reason';
import { normalizeAudioEffects } from '@/lib/normalize-audio-effects';
import { useTRPC } from '@/lib/trpc';
import {
  AUDIO_STAGE_LABELS,
  type AudioClientPrefs,
  type AudioEffectsState,
  type AudioScope,
  COMPRESSOR_PRESET_NAMES,
  CROSSFEED_PROFILES,
  DEFAULT_AUDIO_EFFECTS,
  EQ_BAND_FREQUENCIES,
  EQ_PRESET_NAMES,
  NORMALIZE_TARGETS,
  REPLAYGAIN_MODES,
  RESAMPLE_QUALITIES,
  RESAMPLE_RATES,
  SPATIAL_MODES,
  VISUALISATION_MODES,
  type VisualisationMode,
} from '@/lib/video-audio';
import type { SinkElement } from './part-01';
import { labelClass, selectClass } from './part-01';
import { Slider } from './slider';
import { Toggle } from './toggle';

/**
 * Video slice 12 sidebar section (parity §10 audio output & effects):
 * output-device selection via setSinkId, the ordered server audio
 * chain (normalisation/EQ/compressor/spatial/pitch/karaoke/dialogue/
 * ReplayGain/resample, applied by reopening at position), ReplayGain
 * scan/write for the current file, visualisation mode and queue
 * crossfade/gapless preload. Persistence scope mirrors Display.
 */
export function VideoAudioSection({
  audio,
  scope,
  currentPath,
  videoRef,
  clientPrefs,
  canVisualise,
  onScope,
  onApply,
  onClientPrefs,
}: {
  audio: AudioEffectsState;
  scope: AudioScope;
  currentPath: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  clientPrefs: AudioClientPrefs;
  canVisualise: boolean;
  onScope: (scope: AudioScope) => void;
  onApply: (audio: AudioEffectsState) => void;
  onClientPrefs: (prefs: AudioClientPrefs) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [draft, setDraft] = useState<AudioEffectsState | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceStatus, setDeviceStatus] = useState('');
  const state = draft ?? audio;
  const set = (patch: Partial<AudioEffectsState>) =>
    setDraft(normalizeAudioEffects({ ...state, ...patch }));
  const sinkSupported =
    typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setDeviceStatus('Device enumeration unavailable in this browser.');
      return;
    }
    const all = await navigator.mediaDevices.enumerateDevices().catch((error) => {
      reportCaughtError('enumerate video audio output devices', error);
      return [];
    });
    setDevices(all.filter((device) => device.kind === 'audiooutput'));
  }, []);
  useEffect(() => {
    fireAndForget('refresh video audio output devices', refreshDevices());
  }, [refreshDevices]);

  const applyDevice = async (deviceId: string) => {
    onClientPrefs({ ...clientPrefs, outputDeviceId: deviceId });
    const element = videoRef.current as SinkElement | null;
    if (!element?.setSinkId) {
      setDeviceStatus('setSinkId unsupported here — native output routing arrives with Tauri.');
      return;
    }
    try {
      await element.setSinkId(deviceId);
      setDeviceStatus(deviceId ? 'Output device switched.' : 'Output: system default.');
    } catch (cause) {
      setDeviceStatus(cause instanceof Error ? cause.message : 'Output switch failed.');
    }
  };

  const scan = useMutation(
    trpc.video.replayGainScan.mutationOptions({
      onSuccess: (result) => {
        const first = result.results[0];
        if (first?.error)
          toast.errorCopy({
            what: t('errorCopy.replayGainWhat'),
            why: errorReason(first.error),
            action: t('errorCopy.replayGainAction'),
            preserved: t('errorCopy.replayGainPreserved'),
          });
        else if (first)
          toast.success(
            `ReplayGain ${first.gainDb !== null && first.gainDb >= 0 ? '+' : ''}${first.gainDb} dB` +
              ` (${first.integratedLufs} LUFS)${first.written ? ' — tags written' : ''}`,
          );
      },
      onError: (error) =>
        toast.errorCopy({
          what: t('errorCopy.replayGainWhat'),
          why: errorReason(error),
          action: t('errorCopy.replayGainAction'),
          preserved: t('errorCopy.replayGainPreserved'),
        }),
    }),
  );
  const bands = effectiveEqBands(state);
  const compressor = effectiveCompressor(state);

  const moveStage = (index: number, direction: -1 | 1) => {
    const order = [...state.order];
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target]!, order[index]!];
    set({ order });
  };

  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <AudioLines className="size-3.5" /> Audio
      </h3>

      <label className={labelClass}>
        <span className="w-24 shrink-0">Output device</span>
        <ChoiceSelect
          className={selectClass}
          value={clientPrefs.outputDeviceId}
          aria-label="Audio output device"
          disabled={!sinkSupported}
          onValueChange={(event) => void applyDevice(event)}
        >
          <option value="">System default</option>
          {devices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label || `Output ${device.deviceId.slice(0, 8)}`}
            </option>
          ))}
        </ChoiceSelect>
        <Button size="sm" variant="outline" onClick={() => void refreshDevices()}>
          Refresh
        </Button>
      </label>
      <p className="text-xs text-muted-foreground">
        {sinkSupported
          ? deviceStatus ||
            'Labels appear after microphone permission; routing applies to this panel.'
          : 'setSinkId unsupported in this browser — native output routing arrives with Tauri.'}
      </p>

      <div className="flex items-center gap-3">
        <Toggle
          label="Bypass all effects"
          checked={state.bypassAll}
          onChange={(value) => set({ bypassAll: value })}
        />
        <label className={labelClass}>
          <span>Save for</span>
          <ChoiceSelect
            className={selectClass}
            value={scope}
            aria-label="Audio settings scope"
            onValueChange={(event) => onScope(event as AudioScope)}
          >
            <option value="global">All files</option>
            <option value="per-file">This file</option>
          </ChoiceSelect>
        </label>
      </div>

      <Toggle
        label="Loudness normalisation (EBU R128)"
        checked={state.normalizeEnabled}
        onChange={(value) => set({ normalizeEnabled: value })}
      />
      {state.normalizeEnabled ? (
        <label className={labelClass}>
          <span className="w-24 shrink-0">Target</span>
          <ChoiceSelect
            className={selectClass}
            value={state.normalizeTargetLufs}
            aria-label="Normalisation target"
            onValueChange={(event) => set({ normalizeTargetLufs: Number(event) })}
          >
            {NORMALIZE_TARGETS.map((target) => (
              <option key={target.id} value={target.lufs}>
                {target.label}
              </option>
            ))}
          </ChoiceSelect>
        </label>
      ) : null}

      <Toggle
        label="Equalizer (10-band)"
        checked={state.eqEnabled}
        onChange={(value) => set({ eqEnabled: value })}
      />
      {state.eqEnabled ? (
        <>
          <label className={labelClass}>
            <span className="w-24 shrink-0">EQ preset</span>
            <ChoiceSelect
              className={selectClass}
              value={state.eqPreset}
              aria-label="EQ preset"
              onValueChange={(event) => set({ eqPreset: event as AudioEffectsState['eqPreset'] })}
            >
              {EQ_PRESET_NAMES.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          {EQ_BAND_FREQUENCIES.map((frequency, index) => (
            <Slider
              key={frequency}
              label={frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`}
              value={bands[index] ?? 0}
              min={-20}
              max={20}
              step={0.5}
              unit=" dB"
              onChange={(value) => {
                const next = [...bands];
                next[index] = value;
                set({ eqPreset: 'custom', eqBands: next });
              }}
            />
          ))}
        </>
      ) : null}
      <Slider
        label="Preamp gain"
        value={state.preampDb}
        min={-20}
        max={20}
        step={0.5}
        unit=" dB"
        onChange={(value) => set({ preampDb: value })}
      />

      <Toggle
        label="Compressor / night mode"
        checked={state.compressorEnabled}
        onChange={(value) => set({ compressorEnabled: value })}
      />
      {state.compressorEnabled ? (
        <>
          <label className={labelClass}>
            <span className="w-24 shrink-0">Preset</span>
            <ChoiceSelect
              className={selectClass}
              value={state.compressorPreset}
              aria-label="Compressor preset"
              onValueChange={(event) =>
                set({
                  compressorPreset: event as AudioEffectsState['compressorPreset'],
                })
              }
            >
              {COMPRESSOR_PRESET_NAMES.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <Slider
            label="Threshold"
            value={compressor.thresholdDb}
            min={-60}
            max={0}
            step={1}
            unit=" dB"
            onChange={(value) =>
              set({
                compressorPreset: 'custom',
                compThresholdDb: value,
                compRatio: compressor.ratio,
                compAttackMs: compressor.attackMs,
                compReleaseMs: compressor.releaseMs,
                compMakeupDb: compressor.makeupDb,
              })
            }
          />
          <Slider
            label="Ratio"
            value={compressor.ratio}
            min={1}
            max={20}
            step={0.5}
            onChange={(value) =>
              set({
                compressorPreset: 'custom',
                compRatio: value,
                compThresholdDb: compressor.thresholdDb,
                compAttackMs: compressor.attackMs,
                compReleaseMs: compressor.releaseMs,
                compMakeupDb: compressor.makeupDb,
              })
            }
          />
          <Slider
            label="Makeup gain"
            value={compressor.makeupDb}
            min={0}
            max={24}
            step={0.5}
            unit=" dB"
            onChange={(value) =>
              set({
                compressorPreset: 'custom',
                compMakeupDb: value,
                compThresholdDb: compressor.thresholdDb,
                compRatio: compressor.ratio,
                compAttackMs: compressor.attackMs,
                compReleaseMs: compressor.releaseMs,
              })
            }
          />
        </>
      ) : null}

      <label className={labelClass}>
        <span className="w-24 shrink-0">Spatial</span>
        <ChoiceSelect
          className={selectClass}
          value={state.spatialMode}
          aria-label="Spatial mode"
          onValueChange={(event) => set({ spatialMode: event as AudioEffectsState['spatialMode'] })}
        >
          {SPATIAL_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode === 'off'
                ? 'Off'
                : mode === 'widen'
                  ? 'Stereo widening'
                  : mode === 'mono'
                    ? 'Mono downmix'
                    : mode === 'reverse'
                      ? 'Reverse stereo'
                      : mode === 'crossfeed'
                        ? 'Headphone crossfeed (bs2b)'
                        : 'Binaural virtualisation'}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      {state.spatialMode === 'widen' ? (
        <Slider
          label="Stereo width"
          value={state.stereoWidth}
          min={0}
          max={2.5}
          step={0.1}
          onChange={(value) => set({ stereoWidth: value })}
        />
      ) : null}
      {state.spatialMode === 'crossfeed' ? (
        <label className={labelClass}>
          <span className="w-24 shrink-0">Crossfeed</span>
          <ChoiceSelect
            className={selectClass}
            value={state.crossfeedProfile}
            aria-label="Crossfeed profile"
            onValueChange={(event) =>
              set({ crossfeedProfile: event as AudioEffectsState['crossfeedProfile'] })
            }
          >
            {CROSSFEED_PROFILES.map((profile) => (
              <option key={profile} value={profile}>
                {profile}
              </option>
            ))}
          </ChoiceSelect>
        </label>
      ) : null}

      <Slider
        label="Pitch shift"
        value={state.pitchSemitones}
        min={-12}
        max={12}
        step={0.5}
        unit=" st"
        onChange={(value) => set({ pitchSemitones: value })}
      />
      <Toggle
        label="Karaoke vocal removal (centre cut)"
        checked={state.karaokeEnabled}
        onChange={(value) => set({ karaokeEnabled: value })}
      />
      {state.karaokeEnabled ? (
        <Slider
          label="Vocal cut"
          value={state.karaokeStrength}
          min={0}
          max={1}
          step={0.05}
          onChange={(value) => set({ karaokeStrength: value })}
        />
      ) : null}
      <Toggle
        label="Dialogue enhancement"
        checked={state.dialogueEnabled}
        onChange={(value) => set({ dialogueEnabled: value })}
      />

      <label className={labelClass}>
        <span className="w-24 shrink-0">ReplayGain</span>
        <ChoiceSelect
          className={selectClass}
          value={state.replayGainMode}
          aria-label="ReplayGain mode"
          onValueChange={(event) =>
            set({ replayGainMode: event as AudioEffectsState['replayGainMode'] })
          }
        >
          {REPLAYGAIN_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      {state.replayGainMode !== 'off' ? (
        <Toggle
          label="Prevent clipping (peak cap)"
          checked={state.replayGainPreventClipping}
          onChange={(value) => set({ replayGainPreventClipping: value })}
        />
      ) : null}
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={!currentPath || scan.isPending}
          onClick={() => scan.mutate({ paths: [currentPath], write: false })}
        >
          Scan loudness
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!currentPath || scan.isPending}
          onClick={() => scan.mutate({ paths: [currentPath], write: true })}
        >
          Scan + write tags
        </Button>
      </div>
      {scan.data?.results[0] ? (
        <p className="text-xs text-muted-foreground">
          {scan.data.results[0].integratedLufs} LUFS · peak {scan.data.results[0].truePeakDbtp} dBTP
          · gain {scan.data.results[0].gainDb} dB
          {scan.data.results[0].existingGainDb !== null
            ? ` · existing tag ${scan.data.results[0].existingGainDb} dB`
            : ' · no existing tag'}
          {scan.data.results[0].written ? ' · written' : ''}
        </p>
      ) : null}

      <div className="flex gap-1">
        <label className={labelClass}>
          <span>Resample</span>
          <ChoiceSelect
            className={selectClass}
            value={state.resampleRate}
            aria-label="Resample rate"
            onValueChange={(event) => set({ resampleRate: Number(event) })}
          >
            {RESAMPLE_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate === 0 ? 'Source rate' : `${rate / 1000} kHz`}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={labelClass}>
          <span>Quality</span>
          <ChoiceSelect
            className={selectClass}
            value={state.resampleQuality}
            aria-label="Resample quality"
            onValueChange={(event) =>
              set({ resampleQuality: event as AudioEffectsState['resampleQuality'] })
            }
          >
            {RESAMPLE_QUALITIES.map((quality) => (
              <option key={quality} value={quality}>
                {quality}
              </option>
            ))}
          </ChoiceSelect>
        </label>
      </div>

      <div>
        <Toggle
          label="Channel remapping matrix (2 out × 8 in)"
          checked={state.channelMatrixEnabled}
          onChange={(value) => set({ channelMatrixEnabled: value })}
        />
        {state.channelMatrixEnabled ? (
          <div className="mt-1 flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <span className="w-6 shrink-0" />
              {['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lb', 'Rb'].map((channel) => (
                <span
                  key={channel}
                  className="min-w-0 flex-1 text-center text-xs text-muted-foreground"
                >
                  {channel}
                </span>
              ))}
            </div>
            {[0, 1].map((row) => (
              <div key={row} className="flex items-center gap-1">
                <span className="w-6 shrink-0 text-xs text-muted-foreground">
                  {row === 0 ? 'L' : 'R'}
                </span>
                {['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lb', 'Rb'].map((channel, col) => (
                  <NumericInput
                    key={channel}
                    className="h-7 min-w-0 flex-1 px-1 text-xs"
                    min={-2}
                    max={2}
                    step={0.1}
                    value={state.channelMatrix[row * 8 + col] ?? 0}
                    aria-label={`Matrix ${row === 0 ? 'L' : 'R'} from input ${col + 1}`}
                    onChange={(gain) => {
                      const channelMatrix = [...state.channelMatrix];
                      channelMatrix[row * 8 + col] = gain;
                      set({ channelMatrix });
                    }}
                  />
                ))}
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Inputs: L R C LFE Ls Rs Lb Rb. Identity = L←1, R←2.
            </p>
          </div>
        ) : null}
      </div>

      <div>
        <p className="mb-1 text-xs text-muted-foreground">Filter chain order</p>
        {state.order.map((stage, index) => (
          <div key={stage} className="flex items-center gap-1 text-xs text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">
              {index + 1}. {AUDIO_STAGE_LABELS[stage]}
            </span>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`Move ${AUDIO_STAGE_LABELS[stage]} up`}
              disabled={index === 0}
              onClick={() => moveStage(index, -1)}
            >
              ↑
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`Move ${AUDIO_STAGE_LABELS[stage]} down`}
              disabled={index === state.order.length - 1}
              onClick={() => moveStage(index, 1)}
            >
              ↓
            </Button>
          </div>
        ))}
        <p className="mt-1 text-xs text-muted-foreground">Resampling always runs last.</p>
      </div>

      <div className="flex gap-1">
        <Button
          size="sm"
          disabled={draft === null}
          onClick={() => {
            onApply(state);
            setDraft(null);
          }}
        >
          <Volume2 /> Apply audio chain
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onApply(DEFAULT_AUDIO_EFFECTS);
            setDraft(null);
          }}
        >
          Reset
        </Button>
      </div>

      <label className={labelClass}>
        <span className="w-24 shrink-0">Visualisation</span>
        <ChoiceSelect
          className={selectClass}
          value={clientPrefs.visualisation}
          aria-label="Audio visualisation"
          onValueChange={(event) =>
            onClientPrefs({
              ...clientPrefs,
              visualisation: event as VisualisationMode,
            })
          }
        >
          {VISUALISATION_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode === 'vu' ? 'VU meters' : mode === 'cover' ? 'Cover art card' : mode}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      {clientPrefs.visualisation !== 'off' &&
      clientPrefs.visualisation !== 'cover' &&
      !canVisualise ? (
        <p className="text-xs text-muted-foreground">
          Visualisation needs a same-origin source (workspace file or relay); direct cross-origin
          streams stay unrouted so they cannot mute.
        </p>
      ) : null}
      <Slider
        label="Queue crossfade"
        value={clientPrefs.crossfadeSec}
        min={0}
        max={12}
        step={0.5}
        unit=" s"
        onChange={(value) => onClientPrefs({ ...clientPrefs, crossfadeSec: value })}
      />
      <Toggle
        label="Gapless preload next queue item"
        checked={clientPrefs.gaplessPreload}
        onChange={(value) => onClientPrefs({ ...clientPrefs, gaplessPreload: value })}
      />
    </section>
  );
}

// ------------------------------------------------ visualisation -----
