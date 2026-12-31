import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Camera, ClipboardCopy, Images } from 'lucide-react';
import { useState } from 'react';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getSettingsValues } from '@/lib/get-settings-values';
import {
  deriveVideoPreferenceEffects,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';
import {
  DEFAULT_SNAPSHOT_OPTIONS,
  type FrameExtractionMode,
  type SnapshotOptions,
} from '@/lib/video-snapshot';

/**
 * Video slice 17 sidebar section (parity §18 Snapshot & Frame
 * Capture): format / subtitles / adjustments / crop toggles,
 * original vs display resolution, save folder + sequential pattern,
 * copy-frame-to-clipboard, burst / interval / scene extraction and
 * the preview gallery. Defaults come from the §17 video.*
 * preferences; the server renders every frame.
 */

export interface SnapshotPreview {
  url: string;
  fileName: string;
  description: string;
  savedPath: string | null;
}

export interface SnapshotRequestInput {
  options: SnapshotOptions;
  directory: string;
  pattern: string;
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
    <label className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <Checkbox aria-label={label} checked={checked} onCheckedChange={(event) => onChange(event)} />
    </label>
  );
}

export function VideoSnapshotSection({
  disabled,
  busy,
  lastSnapshot,
  frames,
  onTake,
  onCopyFrame,
  onExtract,
}: {
  disabled: boolean;
  busy: boolean;
  lastSnapshot: SnapshotPreview | null;
  frames: SnapshotPreview[];
  onTake: (input: SnapshotRequestInput) => void;
  onCopyFrame: (input: SnapshotRequestInput) => void;
  onExtract: (
    input: SnapshotRequestInput & {
      mode: FrameExtractionMode;
      count: number;
      intervalSec: number;
      sceneThreshold: number;
    },
  ) => void;
}) {
  const [initial] = useState(() =>
    deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues())),
  );
  const [options, setOptions] = useState<SnapshotOptions>({
    ...DEFAULT_SNAPSHOT_OPTIONS,
    format: initial.snapshotFormat,
    includeSubtitles: initial.snapshotWithSubtitles,
    resolution: initial.snapshotResolution,
  });
  const [directory, setDirectory] = useState(initial.snapshotDirectory);
  const [pattern, setPattern] = useState(initial.snapshotPattern);
  const [mode, setMode] = useState<FrameExtractionMode>('burst');
  const [count, setCount] = useState(5);
  const [intervalSec, setIntervalSec] = useState(1);
  const [sceneThreshold, setSceneThreshold] = useState(0.4);
  const request: SnapshotRequestInput = { options, directory, pattern };
  const patch = (next: Partial<SnapshotOptions>) => setOptions((prior) => ({ ...prior, ...next }));

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Camera className="size-4" /> Snapshot & frames
      </div>
      <div className="flex gap-2">
        <ChoiceSelect
          aria-label="Snapshot format"
          className="h-7 rounded-md border bg-background px-1 text-xs"
          value={options.format}
          onValueChange={(event) => patch({ format: event as SnapshotOptions['format'] })}
        >
          <option value="jpeg">JPEG</option>
          <option value="png">PNG</option>
        </ChoiceSelect>
        <ChoiceSelect
          aria-label="Snapshot resolution"
          className="h-7 flex-1 rounded-md border bg-background px-1 text-xs"
          value={options.resolution}
          onValueChange={(event) => patch({ resolution: event as SnapshotOptions['resolution'] })}
        >
          <option value="original">Original resolution</option>
          <option value="display">Display size</option>
        </ChoiceSelect>
      </div>
      <Toggle
        label="Include subtitles"
        checked={options.includeSubtitles}
        onChange={(value) => patch({ includeSubtitles: value })}
      />
      <Toggle
        label="Include adjustments & effects"
        checked={options.includeAdjustments}
        onChange={(value) => patch({ includeAdjustments: value })}
      />
      <Toggle
        label="Include crop & geometry"
        checked={options.includeCrop}
        onChange={(value) => patch({ includeCrop: value })}
      />
      <Input
        value={directory}
        onChange={(event) => setDirectory(event.target.value)}
        aria-label="Snapshot save folder"
        placeholder="Save folder (workspace-relative, empty = download)"
      />
      <Input
        value={pattern}
        onChange={(event) => setPattern(event.target.value)}
        aria-label="Snapshot filename pattern"
        placeholder="Pattern: {title} {time} {date} {seq}"
      />
      <div className="flex gap-2">
        <Button size="sm" disabled={disabled || busy} onClick={() => onTake(request)}>
          <Camera /> Snapshot
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => onCopyFrame(request)}
        >
          <ClipboardCopy /> Copy frame
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <ChoiceSelect
          aria-label="Frame extraction mode"
          className="h-7 rounded-md border bg-background px-1 text-xs"
          value={mode}
          onValueChange={(event) => setMode(event as FrameExtractionMode)}
        >
          <option value="burst">Burst</option>
          <option value="interval">Every N seconds</option>
          <option value="scene">Scene changes</option>
        </ChoiceSelect>
        {mode === 'burst' ? (
          <NumericInput
            id="video-snapshot-count"
            min={1}
            max={60}
            value={count}
            aria-label="Burst frame count"
            className="w-16"
            onChange={setCount}
          />
        ) : null}
        {mode !== 'scene' ? (
          <NumericInput
            id="video-snapshot-interval"
            min={0.04}
            step={0.5}
            value={intervalSec}
            aria-label="Extraction interval seconds"
            className="w-20"
            onChange={setIntervalSec}
          />
        ) : (
          <NumericInput
            id="video-snapshot-scene-threshold"
            min={0.05}
            max={0.95}
            step={0.05}
            value={sceneThreshold}
            aria-label="Scene threshold"
            className="w-20"
            onChange={setSceneThreshold}
          />
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => onExtract({ ...request, mode, count, intervalSec, sceneThreshold })}
        >
          <Images /> Extract
        </Button>
      </div>
      {lastSnapshot ? (
        <figure className="flex flex-col gap-1">
          <img
            src={lastSnapshot.url}
            alt={lastSnapshot.fileName}
            className="w-full rounded-md border object-contain"
          />
          <figcaption className="text-xs text-muted-foreground">
            {lastSnapshot.description}
            {lastSnapshot.savedPath ? ` · saved to ${lastSnapshot.savedPath}` : ''}
          </figcaption>
        </figure>
      ) : null}
      {frames.length > 1 ? (
        <div className="grid grid-cols-3 gap-1">
          {frames.map((frame) => (
            <a key={frame.url} href={frame.url} target="_blank" rel="noreferrer">
              <img
                src={frame.url}
                alt={frame.fileName}
                className="aspect-video w-full rounded border object-cover"
              />
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}
