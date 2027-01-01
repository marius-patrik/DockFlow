import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'w-full rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';

function download(name: string, base64: string, type: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Slice 10 panel section: frame animation + video timeline (clips,
 * keyframes, audio), GIF/video export, normal map / heightfield, and
 * variables + data sets. All rendering is server-side (image.* MCP). */
export function TimelineSection({
  doc,
  activeLayer,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  onDone: () => void;
}) {
  const trpc = getImageHost().useTrpc();
  const onSuccess = { onSuccess: onDone };
  const state = useQuery(trpc.image.timelineState.queryOptions({ id: doc.id }));
  const timeline = state.data?.timeline;
  const uid = useId();
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [delayMs, setDelayMs] = useState(100);
  const [tweenSteps, setTweenSteps] = useState(5);
  const [csv, setCsv] = useState('name,headline,showBadge\nSpring,Hello,true\n');
  const [varName, setVarName] = useState('headline');
  const [varKind, setVarKind] = useState<'visibility' | 'text' | 'pixel'>('text');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setTimeline = useMutation(trpc.image.setTimeline.mutationOptions(onSuccess));
  const createFrames = useMutation(trpc.image.createFrameAnimation.mutationOptions(onSuccess));
  const addFrame = useMutation(trpc.image.addFrame.mutationOptions(onSuccess));
  const deleteFrame = useMutation(trpc.image.deleteFrame.mutationOptions(onSuccess));
  const setDelay = useMutation(trpc.image.setFrameDelay.mutationOptions(onSuccess));
  const reverse = useMutation(trpc.image.reverseFrames.mutationOptions(onSuccess));
  const tween = useMutation(trpc.image.tweenFrames.mutationOptions(onSuccess));
  const optimize = useMutation(trpc.image.optimizeAnimation.mutationOptions(onSuccess));
  const flatten = useMutation(trpc.image.flattenFramesIntoLayers.mutationOptions(onSuccess));
  const applyFrame = useMutation(trpc.image.applyFrame.mutationOptions(onSuccess));
  const addClip = useMutation(trpc.image.addVideoClip.mutationOptions(onSuccess));
  const splitClip = useMutation(trpc.image.splitClipAt.mutationOptions(onSuccess));
  const removeClip = useMutation(trpc.image.removeClip.mutationOptions(onSuccess));
  const setKeyframe = useMutation(trpc.image.setKeyframe.mutationOptions(onSuccess));
  const setAudio = useMutation(trpc.image.setAudioTrack.mutationOptions(onSuccess));
  const exportGif = useMutation(trpc.image.exportGif.mutationOptions());
  const exportVideo = useMutation(trpc.image.exportVideo.mutationOptions());
  const normalMap = useMutation(trpc.image.normalMapLayer.mutationOptions(onSuccess));
  const heightfield = useQuery({
    ...trpc.image.heightfieldObj.queryOptions({ id: doc.id, layerId: activeLayer ?? '', depth: 1 }),
    enabled: false,
  });
  const defineVariable = useMutation(trpc.image.defineVariable.mutationOptions(onSuccess));
  const importSets = useMutation(trpc.image.importDataSets.mutationOptions(onSuccess));
  const applySet = useMutation(trpc.image.applyDataSet.mutationOptions(onSuccess));
  const exportSets = useMutation(trpc.image.exportDataSets.mutationOptions());

  const frames = timeline?.frames ?? [];
  const preview = useQuery({
    ...trpc.image.framePreview.queryOptions({ id: doc.id, index: frameIndex }),
    enabled: frames.length > 0 && frameIndex < frames.length,
  });

  useEffect(() => {
    if (!playing || !frames.length) return;
    const frame = frames[frameIndex % frames.length]!;
    timer.current = setTimeout(
      () => setFrameIndex((i) => (i + 1) % frames.length),
      Math.max(20, frame.delayMs),
    );
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [playing, frameIndex, frames]);

  return (
    <div className="space-y-2 border-t pt-2">
      <div className="text-xs font-semibold">Timeline &amp; variables</div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant={timeline?.kind === 'frames' ? 'default' : 'outline'}
          onClick={() => setTimeline.mutate({ id: doc.id, kind: 'frames' })}
        >
          Frame animation
        </Button>
        <Button
          size="sm"
          variant={timeline?.kind === 'video' ? 'default' : 'outline'}
          onClick={() => setTimeline.mutate({ id: doc.id, kind: 'video' })}
        >
          Video timeline
        </Button>
        <span className={labelCls}>
          {frames.length} frames · {timeline?.clips.length ?? 0} clips ·{' '}
          {(state.data?.durationSec ?? 0).toFixed(2)}s
        </span>
      </div>

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => createFrames.mutate({ id: doc.id, fromLayers: false, delayMs })}
        >
          New frame animation
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => createFrames.mutate({ id: doc.id, fromLayers: true, delayMs })}
        >
          Frames from layers
        </Button>
        <Button size="sm" variant="outline" onClick={() => addFrame.mutate({ id: doc.id })}>
          Add frame
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!frames.length}
          onClick={() => addFrame.mutate({ id: doc.id, duplicateIndex: frameIndex })}
        >
          Duplicate frame
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!frames.length}
          onClick={() => deleteFrame.mutate({ id: doc.id, index: frameIndex })}
        >
          Delete frame
        </Button>
        <Button size="sm" variant="outline" onClick={() => reverse.mutate({ id: doc.id })}>
          Reverse
        </Button>
        <Button size="sm" variant="outline" onClick={() => optimize.mutate({ id: doc.id })}>
          Optimise
        </Button>
        <Button size="sm" variant="outline" onClick={() => flatten.mutate({ id: doc.id })}>
          Flatten to layers
        </Button>
      </div>

      {frames.length > 0 && (
        <div className="space-y-1">
          <div className="relative">
            {(preview.data?.onion ?? []).map((skin) => (
              <img
                key={skin.index}
                alt=""
                src={`data:image/png;base64,${skin.pngBase64}`}
                className="absolute inset-0 w-full"
                style={{ opacity: skin.opacity }}
              />
            ))}
            {preview.data && (
              <img
                alt={`Frame ${frameIndex + 1}`}
                src={`data:image/png;base64,${preview.data.pngBase64}`}
                className="relative w-full rounded border"
              />
            )}
          </div>
          <input
            type="range"
            min={0}
            max={frames.length - 1}
            value={Math.min(frameIndex, frames.length - 1)}
            onChange={(e) => setFrameIndex(Number(e.target.value))}
            className="w-full"
            aria-label="Playhead"
          />
          <div className="flex flex-wrap items-center gap-1">
            <Button size="sm" variant="outline" onClick={() => setPlaying((p) => !p)}>
              {playing ? 'Pause' : 'Play'}
            </Button>
            <span className={labelCls}>
              Frame {Math.min(frameIndex + 1, frames.length)}/{frames.length}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => applyFrame.mutate({ id: doc.id, index: frameIndex })}
            >
              Apply frame
            </Button>
            <label htmlFor={`${uid}-delay-ms`} className={labelCls}>
              Delay ms
              <NumericInput
                id={`${uid}-delay-ms`}
                className={inputCls}
                min={0}
                step={10}
                unit="ms"
                value={delayMs}
                onChange={setDelayMs}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDelay.mutate({ id: doc.id, index: frameIndex, delayMs })}
            >
              Set delay
            </Button>
            <label htmlFor={`${uid}-tween-steps`} className={labelCls}>
              Tween steps
              <NumericInput
                id={`${uid}-tween-steps`}
                className={inputCls}
                min={1}
                step={1}
                value={tweenSteps}
                onChange={setTweenSteps}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={frameIndex >= frames.length - 1}
              onClick={() =>
                tween.mutate({
                  id: doc.id,
                  fromIndex: frameIndex,
                  steps: tweenSteps,
                  position: true,
                  opacity: true,
                  effects: true,
                })
              }
            >
              Tween to next
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setTimeline.mutate({
                  id: doc.id,
                  onionSkin: {
                    enabled: !timeline?.onionSkin.enabled,
                    before: 1,
                    after: 1,
                    opacity: 0.35,
                  },
                })
              }
            >
              Onion skins {timeline?.onionSkin.enabled ? 'on' : 'off'}
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-1">
        <div className={labelCls}>Video clips</div>
        {(timeline?.clips ?? []).map((clip) => (
          <div key={clip.id} className="flex flex-wrap items-center gap-1 text-xs">
            <span>
              {clip.name} · {clip.startSec.toFixed(1)}s + {clip.durationSec.toFixed(1)}s ·{' '}
              {clip.keyframes.length} keyframes
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                splitClip.mutate({
                  id: doc.id,
                  clipId: clip.id,
                  atSec: clip.startSec + clip.durationSec / 2,
                })
              }
            >
              Split
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setKeyframe.mutate({
                  id: doc.id,
                  clipId: clip.id,
                  property: 'opacity',
                  timeSec: 0,
                  value: 0,
                  interpolation: 'linear',
                })
              }
            >
              Fade-in keyframe
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => removeClip.mutate({ id: doc.id, clipId: clip.id, mode: 'lift' })}
            >
              Lift
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => removeClip.mutate({ id: doc.id, clipId: clip.id, mode: 'extract' })}
            >
              Extract
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={!activeLayer}
            onClick={() =>
              activeLayer &&
              addClip.mutate({
                id: doc.id,
                layerId: activeLayer,
                startSec: 0,
                durationSec: 5,
                sourceFps: 24,
              })
            }
          >
            Clip from active layer
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setAudio.mutate({
                id: doc.id,
                name: 'Audio',
                volume: 1,
                fadeInSec: 0.5,
                fadeOutSec: 0.5,
                muted: !!timeline?.audio && !timeline.audio.muted,
              })
            }
          >
            Audio track {timeline?.audio ? (timeline.audio.muted ? '(muted)' : '(on)') : ''}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={!frames.length || exportGif.isPending}
          onClick={() =>
            exportGif.mutate(
              { id: doc.id, dither: true },
              { onSuccess: (r) => download(`${doc.name}.gif`, r.gifBase64, 'image/gif') },
            )
          }
        >
          Export GIF
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={exportVideo.isPending}
          onClick={() =>
            exportVideo.mutate(
              { id: doc.id, format: 'mp4', alpha: false },
              { onSuccess: (r) => download(`${doc.name}.mp4`, r.videoBase64, 'video/mp4') },
            )
          }
        >
          Render MP4
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!activeLayer}
          onClick={() =>
            activeLayer && normalMap.mutate({ id: doc.id, layerId: activeLayer, strength: 2 })
          }
        >
          Normal map
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!activeLayer}
          onClick={() =>
            activeLayer &&
            void heightfield.refetch().then((r) => {
              if (r.data) download(`${doc.name}-heightfield.obj`, btoa(r.data.obj), 'text/plain');
            })
          }
        >
          Heightfield OBJ
        </Button>
      </div>

      <div className="space-y-1">
        <div className={labelCls}>Variables &amp; data sets</div>
        {(state.data?.variables ?? []).map((v) => (
          <div key={v.id} className="text-xs">
            {v.name} ({v.kind})
          </div>
        ))}
        <div className="flex flex-wrap items-end gap-1">
          <label className={labelCls}>
            Name
            <Input
              className={inputCls}
              value={varName}
              onChange={(e) => setVarName(e.target.value)}
            />
          </label>
          <label className={labelCls}>
            Kind
            <ChoiceSelect
              className={inputCls}
              value={varKind}
              onValueChange={(e) => setVarKind(e as typeof varKind)}
            >
              <option value="text">Text replacement</option>
              <option value="visibility">Visibility</option>
              <option value="pixel">Pixel replacement</option>
            </ChoiceSelect>
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={!activeLayer}
            onClick={() =>
              activeLayer &&
              defineVariable.mutate({
                id: doc.id,
                name: varName,
                kind: varKind,
                layerId: activeLayer,
              })
            }
          >
            Define on active layer
          </Button>
        </div>
        <Textarea
          className={inputCls}
          rows={3}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          aria-label="Data set CSV"
        />
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => importSets.mutate({ id: doc.id, csv, replace: true })}
          >
            Import CSV data sets
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!state.data?.dataSets.length}
            onClick={() =>
              exportSets.mutate(
                { id: doc.id },
                {
                  onSuccess: (r) => {
                    for (const file of r.files) download(file.name, file.pngBase64, 'image/png');
                  },
                },
              )
            }
          >
            Export data sets as files
          </Button>
        </div>
        {(state.data?.dataSets ?? []).map((set) => (
          <div key={set.id} className="flex items-center gap-1 text-xs">
            <span>{set.name}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => applySet.mutate({ id: doc.id, dataSetId: set.id })}
            >
              Apply
            </Button>
          </div>
        ))}
        {(state.data?.dataSetIssues ?? []).map((issue) => (
          <div key={`${issue.set}-${issue.issue}`} className="text-caption text-destructive">
            {issue.set}: {issue.issue}
          </div>
        ))}
      </div>
    </div>
  );
}
