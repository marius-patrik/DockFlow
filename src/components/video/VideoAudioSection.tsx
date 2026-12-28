import { useMutation } from '@tanstack/react-query';
import { AudioLines, Volume2 } from 'lucide-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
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
  effectiveCompressor,
  effectiveEqBands,
  NORMALIZE_TARGETS,
  normalizeAudioEffects,
  REPLAYGAIN_MODES,
  RESAMPLE_QUALITIES,
  RESAMPLE_RATES,
  SPATIAL_MODES,
  spectrumBars,
  VISUALISATION_MODES,
  type VisualisationMode,
  vuLevel,
} from '@/lib/video-audio';

const selectClass = 'h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs';
const labelClass = 'flex items-center justify-between gap-2 text-xs text-muted-foreground';

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className={labelClass}>
      <span className="w-24 shrink-0">{label}</span>
      <input
        type="range"
        className="min-w-0 flex-1"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="w-14 text-right tabular-nums">
        {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
        {unit ?? ''}
      </span>
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

type SinkElement = HTMLMediaElement & { setSinkId?: (deviceId: string) => Promise<void> };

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
  const trpc = useTRPC();
  const [draft, setDraft] = useState<AudioEffectsState | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceStatus, setDeviceStatus] = useState('');
  const state = draft ?? audio;
  const set = (patch: Partial<AudioEffectsState>) =>
    setDraft(normalizeAudioEffects({ ...state, ...patch }));
  const sinkSupported =
    typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

  const refreshDevices = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setDeviceStatus('Device enumeration unavailable in this browser.');
      return;
    }
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    setDevices(all.filter((device) => device.kind === 'audiooutput'));
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: enumerate once on mount
  useEffect(() => {
    void refreshDevices();
  }, []);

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
        if (first?.error) toast.error(first.error);
        else if (first)
          toast.success(
            `ReplayGain ${first.gainDb !== null && first.gainDb >= 0 ? '+' : ''}${first.gainDb} dB` +
              ` (${first.integratedLufs} LUFS)${first.written ? ' — tags written' : ''}`,
          );
      },
      onError: (error) => toast.error(error.message),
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
        <select
          className={selectClass}
          value={clientPrefs.outputDeviceId}
          aria-label="Audio output device"
          disabled={!sinkSupported}
          onChange={(event) => void applyDevice(event.target.value)}
        >
          <option value="">System default</option>
          {devices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label || `Output ${device.deviceId.slice(0, 8)}`}
            </option>
          ))}
        </select>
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
          <select
            className={selectClass}
            value={scope}
            aria-label="Audio settings scope"
            onChange={(event) => onScope(event.target.value as AudioScope)}
          >
            <option value="global">All files</option>
            <option value="per-file">This file</option>
          </select>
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
          <select
            className={selectClass}
            value={state.normalizeTargetLufs}
            aria-label="Normalisation target"
            onChange={(event) => set({ normalizeTargetLufs: Number(event.target.value) })}
          >
            {NORMALIZE_TARGETS.map((target) => (
              <option key={target.id} value={target.lufs}>
                {target.label}
              </option>
            ))}
          </select>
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
            <select
              className={selectClass}
              value={state.eqPreset}
              aria-label="EQ preset"
              onChange={(event) =>
                set({ eqPreset: event.target.value as AudioEffectsState['eqPreset'] })
              }
            >
              {EQ_PRESET_NAMES.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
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
            <select
              className={selectClass}
              value={state.compressorPreset}
              aria-label="Compressor preset"
              onChange={(event) =>
                set({
                  compressorPreset: event.target.value as AudioEffectsState['compressorPreset'],
                })
              }
            >
              {COMPRESSOR_PRESET_NAMES.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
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
        <select
          className={selectClass}
          value={state.spatialMode}
          aria-label="Spatial mode"
          onChange={(event) =>
            set({ spatialMode: event.target.value as AudioEffectsState['spatialMode'] })
          }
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
        </select>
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
          <select
            className={selectClass}
            value={state.crossfeedProfile}
            aria-label="Crossfeed profile"
            onChange={(event) =>
              set({ crossfeedProfile: event.target.value as AudioEffectsState['crossfeedProfile'] })
            }
          >
            {CROSSFEED_PROFILES.map((profile) => (
              <option key={profile} value={profile}>
                {profile}
              </option>
            ))}
          </select>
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
        <select
          className={selectClass}
          value={state.replayGainMode}
          aria-label="ReplayGain mode"
          onChange={(event) =>
            set({ replayGainMode: event.target.value as AudioEffectsState['replayGainMode'] })
          }
        >
          {REPLAYGAIN_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode}
            </option>
          ))}
        </select>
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
          <select
            className={selectClass}
            value={state.resampleRate}
            aria-label="Resample rate"
            onChange={(event) => set({ resampleRate: Number(event.target.value) })}
          >
            {RESAMPLE_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate === 0 ? 'Source rate' : `${rate / 1000} kHz`}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          <span>Quality</span>
          <select
            className={selectClass}
            value={state.resampleQuality}
            aria-label="Resample quality"
            onChange={(event) =>
              set({ resampleQuality: event.target.value as AudioEffectsState['resampleQuality'] })
            }
          >
            {RESAMPLE_QUALITIES.map((quality) => (
              <option key={quality} value={quality}>
                {quality}
              </option>
            ))}
          </select>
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
                  <input
                    key={channel}
                    type="number"
                    className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background px-1 text-xs"
                    min={-2}
                    max={2}
                    step={0.1}
                    value={state.channelMatrix[row * 8 + col] ?? 0}
                    aria-label={`Matrix ${row === 0 ? 'L' : 'R'} from input ${col + 1}`}
                    onChange={(event) => {
                      const channelMatrix = [...state.channelMatrix];
                      channelMatrix[row * 8 + col] = Number(event.target.value);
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
            <button
              type="button"
              aria-label={`Move ${AUDIO_STAGE_LABELS[stage]} up`}
              disabled={index === 0}
              onClick={() => moveStage(index, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={`Move ${AUDIO_STAGE_LABELS[stage]} down`}
              disabled={index === state.order.length - 1}
              onClick={() => moveStage(index, 1)}
            >
              ↓
            </button>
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
        <select
          className={selectClass}
          value={clientPrefs.visualisation}
          aria-label="Audio visualisation"
          onChange={(event) =>
            onClientPrefs({
              ...clientPrefs,
              visualisation: event.target.value as VisualisationMode,
            })
          }
        >
          {VISUALISATION_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode === 'vu' ? 'VU meters' : mode === 'cover' ? 'Cover art card' : mode}
            </option>
          ))}
        </select>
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

interface AnalyserGraph {
  context: AudioContext;
  analyser: AnalyserNode;
  left: AnalyserNode;
  right: AnalyserNode;
}
// One MediaElementSource per element, ever: creating a second throws,
// and disconnecting would mute playback, so the graph is kept for the
// element's lifetime (panel remounts reuse it via the WeakMap).
const graphs = new WeakMap<HTMLMediaElement, AnalyserGraph>();

function graphFor(element: HTMLMediaElement): AnalyserGraph {
  const existing = graphs.get(element);
  if (existing) return existing;
  const context = new AudioContext();
  const source = context.createMediaElementSource(element);
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  const splitter = context.createChannelSplitter(2);
  const left = context.createAnalyser();
  const right = context.createAnalyser();
  left.fftSize = 1024;
  right.fftSize = 1024;
  source.connect(analyser);
  analyser.connect(context.destination);
  source.connect(splitter);
  splitter.connect(left, 0);
  splitter.connect(right, 1);
  const graph = { context, analyser, left, right };
  graphs.set(element, graph);
  return graph;
}

/** Spectrum / scope / VU / cover overlay for audio-only playback. */
export function VideoAudioVisualisation({
  videoRef,
  mode,
  title,
  artist,
  album,
  outputDeviceId,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  mode: VisualisationMode;
  title: string;
  artist: string | null;
  album: string | null;
  outputDeviceId: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (mode === 'off' || mode === 'cover') return;
    const element = videoRef.current;
    const canvas = canvasRef.current;
    if (!element || !canvas) return;
    const graph = graphFor(element);
    void graph.context.resume().catch(() => undefined);
    const sinkContext = graph.context as AudioContext & {
      setSinkId?: (deviceId: string) => Promise<void>;
    };
    if (outputDeviceId && sinkContext.setSinkId)
      void sinkContext.setSinkId(outputDeviceId).catch(() => undefined);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const draw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      const colour =
        getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() ||
        '#ffffff';
      ctx.fillStyle = colour;
      ctx.strokeStyle = colour;
      if (mode === 'spectrum') {
        const data = new Uint8Array(graph.analyser.frequencyBinCount);
        graph.analyser.getByteFrequencyData(data);
        const bars = spectrumBars(data, 48);
        const barWidth = width / bars.length;
        bars.forEach((value, index) => {
          const barHeight = Math.max(2, value * height);
          ctx.fillRect(index * barWidth + 1, height - barHeight, barWidth - 2, barHeight);
        });
      } else if (mode === 'scope') {
        const data = new Uint8Array(graph.analyser.fftSize);
        graph.analyser.getByteTimeDomainData(data);
        ctx.lineWidth = 2;
        ctx.beginPath();
        data.forEach((sample, index) => {
          const x = (index / data.length) * width;
          const y = (sample / 255) * height;
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      } else {
        const leftData = new Uint8Array(graph.left.fftSize);
        const rightData = new Uint8Array(graph.right.fftSize);
        graph.left.getByteTimeDomainData(leftData);
        graph.right.getByteTimeDomainData(rightData);
        const levels = [vuLevel(leftData), vuLevel(rightData)];
        levels.forEach((level, index) => {
          const y = height / 2 + (index === 0 ? -36 : 12);
          const rmsWidth = ((level.rmsDb + 60) / 60) * width;
          const peakX = ((level.peakDb + 60) / 60) * width;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(0, y, rmsWidth, 20);
          ctx.globalAlpha = 1;
          ctx.fillRect(peakX - 2, y, 4, 20);
          ctx.font = '12px sans-serif';
          ctx.fillText(`${index === 0 ? 'L' : 'R'} ${level.peakDb.toFixed(1)} dB`, 8, y - 6);
        });
      }
    };
    if (reduced) {
      draw();
      timer = setInterval(draw, 500);
    } else {
      const loop = () => {
        draw();
        frame = requestAnimationFrame(loop);
      };
      loop();
    }
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearInterval(timer);
    };
  }, [mode, videoRef, outputDeviceId]);

  if (mode === 'off') return null;
  if (mode === 'cover') {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background text-center">
        <div>
          <AudioLines className="mx-auto mb-3 size-16 text-muted-foreground" />
          <p className="text-lg font-medium">{title}</p>
          {artist ? <p className="text-sm text-muted-foreground">{artist}</p> : null}
          {album ? <p className="text-sm text-muted-foreground">{album}</p> : null}
        </div>
      </div>
    );
  }
  return (
    <canvas
      ref={canvasRef}
      width={960}
      height={540}
      aria-label={`Audio ${mode} visualisation`}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
