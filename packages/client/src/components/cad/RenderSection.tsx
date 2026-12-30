import { useMutation, useQuery } from '@tanstack/react-query';
import { Clapperboard, Download, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { HonestProgress } from '@/components/ui/progress';
import { cadMotionDecision } from '@/lib/cad/cad-motion-decision';
import { defaultRenderScene } from '@/lib/cad/default-render-scene';
import { normalizeCadAccessibility } from '@/lib/cad/normalize-cad-accessibility';
import { RENDER_ENVIRONMENTS, RENDER_RESOLUTION_PRESETS } from '@/lib/cad/render';
import { sampleStoryboard } from '@/lib/cad/sample-storyboard';
import type { CadAnimationAction, CadDesign, CadRenderScene, CadStoryboard } from '@/lib/cad-types';
import { useTRPC } from '@/lib/trpc';

/**
 * Render & Animation sidebar section (Fusion parity §15): render
 * scenes separate from the design view (environment library + custom
 * image, rotation/exposure/background, ground shadow/reflections,
 * focal-length camera with depth of field, resolution presets,
 * transparent background, supersampling), local preview + server
 * render, batch queue with progress/cancel, turntable export, render
 * gallery, and storyboards (transform/explode/camera/visibility/
 * joint actions, timeline scrub preview, MP4/WebM publish). Agents
 * get the same via `cad.render*`/`cad.animation*` MCP tools.
 */

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';

/** Reduced-motion (§18): CAD pref, else system setting. */
function motionReduced(design: CadDesign): boolean {
  const system =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return cadMotionDecision(normalizeCadAccessibility(design.accessibility).prefs, system).reduced;
}

function downloadBase64(name: string, mime: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block text-xs">
      <span className="text-muted-foreground">
        {label}: {Number(value.toFixed(2))}
      </span>
      <input
        type="range"
        className="w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function RenderSection({
  design,
  designName,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  designName: string;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const trpc = useTRPC();
  const renderScene = useMutation(trpc.cad.renderScene.mutationOptions());
  const renderStart = useMutation(trpc.cad.renderStart.mutationOptions());
  const renderCancel = useMutation(trpc.cad.renderCancel.mutationOptions());
  const turntable = useMutation(trpc.cad.renderTurntable.mutationOptions());
  const animationFrame = useMutation(trpc.cad.animationFrame.mutationOptions());
  const animationPublish = useMutation(trpc.cad.animationPublish.mutationOptions());
  const captureJoint = useMutation(trpc.cad.animationCaptureJoint.mutationOptions());

  const scenes = design.renderScenes ?? [];
  const [sceneId, setSceneId] = useState<string | null>(null);
  const scene = scenes.find((entry) => entry.id === sceneId) ?? scenes[0] ?? null;
  const storyboards = design.storyboards ?? [];
  const [storyboardId, setStoryboardId] = useState<string | null>(null);
  const storyboard =
    storyboards.find((entry) => entry.id === storyboardId) ?? storyboards[0] ?? null;
  const [preview, setPreview] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const jobQuery = useQuery({
    ...trpc.cad.renderJob.queryOptions({ jobId: jobId ?? '' }),
    enabled: jobId !== null,
    refetchInterval: (query) =>
      (query.state.data as { status?: string } | undefined)?.status === 'running' ? 800 : false,
  });
  const jobState = jobQuery.data
    ? { jobId: jobId ?? '', progress: jobQuery.data.progress, status: jobQuery.data.status }
    : null;
  const downloadedJobRef = useRef<string | null>(null);
  useEffect(() => {
    const job = jobQuery.data;
    if (!job || !jobId || job.status === 'running') return;
    if (downloadedJobRef.current === jobId) return;
    downloadedJobRef.current = jobId;
    for (const result of job.results) downloadBase64(result.filename, 'image/png', result.base64);
    if (job.error) onNotice(job.error);
  }, [jobQuery.data, jobId, onNotice]);
  const [scrubSec, setScrubSec] = useState(0);

  const updateScene = (next: CadRenderScene) =>
    onChange({
      ...design,
      renderScenes: scenes.map((entry) => (entry.id === next.id ? next : entry)),
    });
  const updateStoryboard = (next: CadStoryboard) =>
    onChange({
      ...design,
      storyboards: storyboards.map((entry) => (entry.id === next.id ? next : entry)),
    });

  const runRender = async (previewOnly: boolean) => {
    if (!scene) return;
    try {
      const rendered = await renderScene.mutateAsync({
        document: design,
        scene: previewOnly
          ? { ...scene, resolution: { preset: 'preview', width: 640, height: 400 }, samples: 1 }
          : scene,
        designName,
      });
      setPreview(`data:image/png;base64,${rendered.base64}`);
      if (rendered.warning) onNotice(rendered.warning);
      if (!previewOnly) {
        onChange({
          ...design,
          renderGallery: [rendered.galleryEntry, ...(design.renderGallery ?? [])].slice(0, 24),
        });
        downloadBase64(rendered.filename, rendered.mime, rendered.base64);
      }
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'render failed');
    }
  };

  const runQueue = async () => {
    try {
      const started = await renderStart.mutateAsync({ document: design });
      downloadedJobRef.current = null;
      setJobId(started.jobId);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'render queue failed');
    }
  };

  const addAction = (kind: CadAnimationAction['kind']) => {
    if (!storyboard) return;
    const startSec = Math.min(
      storyboard.durationSec,
      storyboard.actions.reduce(
        (end, action) => Math.max(end, action.startSec + action.durationSec),
        0,
      ),
    );
    const base: CadAnimationAction = {
      id: uid('action'),
      name: kind,
      kind,
      startSec,
      durationSec: 2,
      easing: 'ease-in-out',
    };
    if (kind === 'explode') Object.assign(base, { fromFactor: 0, toFactor: 1 });
    if (kind === 'transform')
      Object.assign(base, {
        fromTranslation: [0, 0, 0],
        toTranslation: [0, 0, 30],
        fromRotation: [0, 0, 0],
        toRotation: [0, 0, 90],
      });
    if (kind === 'camera')
      Object.assign(base, {
        fromCamera: { azimuthDeg: 35, elevationDeg: 24, distanceScale: 3.2 },
        toCamera: { azimuthDeg: 145, elevationDeg: 12, distanceScale: 2.4 },
      });
    if (kind === 'visibility') Object.assign(base, { fromOpacity: 1, toOpacity: 0.15 });
    updateStoryboard({
      ...storyboard,
      durationSec: Math.max(storyboard.durationSec, startSec + 2),
      actions: [...storyboard.actions, base],
    });
  };

  const scrubSample = storyboard ? sampleStoryboard(storyboard, scrubSec) : null;

  return (
    <div className="space-y-3 border-t border-border pt-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-muted-foreground">Render & animation</div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const next = defaultRenderScene(uid('scene'), `Scene ${scenes.length + 1}`);
            onChange({ ...design, renderScenes: [...scenes, next] });
            setSceneId(next.id);
          }}
        >
          <Plus className="size-3.5" /> Scene
        </Button>
      </div>

      {scene ? (
        <div className="space-y-2">
          <select
            className={selectClass}
            value={scene.id}
            onChange={(event) => setSceneId(event.target.value)}
            aria-label="Render scene"
          >
            {scenes.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
          <select
            className={selectClass}
            value={scene.environmentId}
            onChange={(event) =>
              updateScene({
                ...scene,
                environmentId: event.target.value as CadRenderScene['environmentId'],
              })
            }
            aria-label="Environment"
          >
            {RENDER_ENVIRONMENTS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
            <option value="custom">Custom image…</option>
          </select>
          {scene.environmentId === 'custom' && (
            <Input
              type="file"
              accept="image/*"
              aria-label="Custom environment image"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () =>
                  updateScene({
                    ...scene,
                    customEnvironmentImage: String(reader.result),
                    customEnvironmentName: file.name,
                  });
                reader.readAsDataURL(file);
              }}
            />
          )}
          <Slider
            label="Environment rotation°"
            value={scene.environmentRotation}
            min={-180}
            max={180}
            step={1}
            onChange={(value) => updateScene({ ...scene, environmentRotation: value })}
          />
          <Slider
            label="Exposure"
            value={scene.exposure}
            min={0.2}
            max={3}
            step={0.05}
            onChange={(value) => updateScene({ ...scene, exposure: value })}
          />
          <Slider
            label="Camera azimuth°"
            value={scene.camera.azimuthDeg}
            min={-180}
            max={180}
            step={1}
            onChange={(value) =>
              updateScene({ ...scene, camera: { ...scene.camera, azimuthDeg: value } })
            }
          />
          <Slider
            label="Camera elevation°"
            value={scene.camera.elevationDeg}
            min={-60}
            max={85}
            step={1}
            onChange={(value) =>
              updateScene({ ...scene, camera: { ...scene.camera, elevationDeg: value } })
            }
          />
          <Slider
            label="Focal length mm"
            value={scene.camera.focalLengthMm}
            min={14}
            max={200}
            step={1}
            onChange={(value) =>
              updateScene({ ...scene, camera: { ...scene.camera, focalLengthMm: value } })
            }
          />
          <Slider
            label="Aperture f/"
            value={scene.camera.aperture}
            min={1.4}
            max={16}
            step={0.1}
            onChange={(value) =>
              updateScene({ ...scene, camera: { ...scene.camera, aperture: value } })
            }
          />
          <Slider
            label="Focus distance ×"
            value={scene.camera.focusScale}
            min={0.4}
            max={2}
            step={0.05}
            onChange={(value) =>
              updateScene({ ...scene, camera: { ...scene.camera, focusScale: value } })
            }
          />
          <div className="grid grid-cols-2 gap-1 text-xs">
            {(
              [
                [
                  'Background',
                  scene.backgroundVisible,
                  (v: boolean) => updateScene({ ...scene, backgroundVisible: v }),
                ],
                [
                  'Transparent',
                  scene.transparentBackground,
                  (v: boolean) => updateScene({ ...scene, transparentBackground: v }),
                ],
                [
                  'Ground',
                  scene.ground.enabled,
                  (v: boolean) =>
                    updateScene({ ...scene, ground: { ...scene.ground, enabled: v } }),
                ],
                [
                  'Shadow',
                  scene.ground.shadowCatcher,
                  (v: boolean) =>
                    updateScene({ ...scene, ground: { ...scene.ground, shadowCatcher: v } }),
                ],
                [
                  'Reflections',
                  scene.ground.reflections,
                  (v: boolean) =>
                    updateScene({ ...scene, ground: { ...scene.ground, reflections: v } }),
                ],
              ] as Array<[string, boolean, (value: boolean) => void]>
            ).map(([label, checked, apply]) => (
              <label key={label} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => apply(event.target.checked)}
                />
                {label}
              </label>
            ))}
          </div>
          <select
            className={selectClass}
            value={scene.resolution.preset}
            onChange={(event) => {
              const preset = RENDER_RESOLUTION_PRESETS.find(
                (entry) => entry.preset === event.target.value,
              );
              if (preset) updateScene({ ...scene, resolution: { ...preset } });
            }}
            aria-label="Resolution"
          >
            {RENDER_RESOLUTION_PRESETS.map((entry) => (
              <option key={entry.preset} value={entry.preset}>
                {entry.preset} {entry.width}×{entry.height}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="secondary" onClick={() => void runRender(true)}>
              Preview
            </Button>
            <Button size="sm" onClick={() => void runRender(false)}>
              Render
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void runQueue()}>
              Queue all scenes
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                try {
                  const result = await turntable.mutateAsync({
                    document: design,
                    scene,
                    frames: motionReduced(design) ? 18 : 36,
                    format: 'mp4',
                  });
                  downloadBase64(result.filename, result.mime, result.base64);
                } catch (error) {
                  onNotice(error instanceof Error ? error.message : 'turntable failed');
                }
              }}
            >
              Turntable MP4
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Delete scene"
              onClick={() =>
                onChange({
                  ...design,
                  renderScenes: scenes.filter((entry) => entry.id !== scene.id),
                })
              }
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
          {jobState && (
            <div className="text-xs text-muted-foreground">
              <HonestProgress
                fraction={jobState.progress}
                status={jobState.status}
                stage={`Queue ${jobState.status}`}
              />
              {jobState.status === 'running' && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void renderCancel.mutateAsync({ jobId: jobState.jobId })}
                >
                  Cancel
                </Button>
              )}
            </div>
          )}
          {preview && (
            <img
              src={preview}
              alt="Render preview"
              className="w-full rounded-md border border-border object-contain"
              style={{
                aspectRatio:
                  scene && scene.resolution.width > 0 && scene.resolution.height > 0
                    ? `${scene.resolution.width} / ${scene.resolution.height}`
                    : '8 / 5',
              }}
            />
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Add a render scene to set up environment, camera and output separate from the design view.
        </p>
      )}

      {(design.renderGallery ?? []).length > 0 && (
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Render gallery</div>
          <div className="grid grid-cols-3 gap-1">
            {(design.renderGallery ?? []).map((entry) => (
              <div key={entry.id} className="space-y-0.5">
                {entry.dataUrl ? (
                  <img
                    src={entry.dataUrl}
                    alt={entry.name}
                    className="aspect-video w-full rounded border border-border object-cover"
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center rounded border border-border text-mini text-muted-foreground">
                    {entry.width}×{entry.height}
                  </div>
                )}
                <div className="flex items-center justify-between text-mini text-muted-foreground">
                  <span className="truncate">{entry.sceneName}</span>
                  {entry.dataUrl && (
                    <Button
                      variant="ghost"
                      size="default"
                      type="button"
                      aria-label={`Download ${entry.name}`}
                      onClick={() => {
                        const anchor = document.createElement('a');
                        anchor.href = entry.dataUrl ?? '';
                        anchor.download = `${entry.name}.png`;
                        anchor.click();
                      }}
                    >
                      <Download className="size-3" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-2">
        <div className="text-xs font-medium text-muted-foreground">Animation</div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const next: CadStoryboard = {
              id: uid('storyboard'),
              name: `Storyboard ${storyboards.length + 1}`,
              kind: 'presentation',
              durationSec: 6,
              fps: motionReduced(design) ? 12 : 24,
              trailLines: true,
              actions: [],
            };
            onChange({ ...design, storyboards: [...storyboards, next] });
            setStoryboardId(next.id);
          }}
        >
          <Plus className="size-3.5" /> Storyboard
        </Button>
      </div>

      {storyboard && (
        <div className="space-y-2">
          <div className="flex gap-1">
            <select
              className={selectClass}
              value={storyboard.id}
              onChange={(event) => setStoryboardId(event.target.value)}
              aria-label="Storyboard"
            >
              {storyboards.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.kind})
                </option>
              ))}
            </select>
            <select
              className={selectClass}
              value={storyboard.kind}
              onChange={(event) =>
                updateStoryboard({
                  ...storyboard,
                  kind: event.target.value as CadStoryboard['kind'],
                })
              }
              aria-label="Storyboard kind"
            >
              <option value="assembly">Assembly</option>
              <option value="exploded">Exploded</option>
              <option value="presentation">Presentation</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-1">
            {(['explode', 'transform', 'camera', 'visibility'] as const).map((kind) => (
              <Button key={kind} size="sm" variant="secondary" onClick={() => addAction(kind)}>
                + {kind}
              </Button>
            ))}
            {(design.joints ?? []).length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const joint = design.joints?.[0];
                  if (!joint) return;
                  try {
                    const { action } = await captureJoint.mutateAsync({
                      document: design,
                      jointId: joint.id,
                      startSec: storyboard.durationSec,
                      durationSec: 2,
                    });
                    updateStoryboard({
                      ...storyboard,
                      durationSec: storyboard.durationSec + 2,
                      actions: [...storyboard.actions, action],
                    });
                  } catch (error) {
                    onNotice(error instanceof Error ? error.message : 'joint capture failed');
                  }
                }}
              >
                + joint capture
              </Button>
            )}
          </div>
          <ul className="space-y-1 text-xs">
            {storyboard.actions.map((action) => (
              <li key={action.id} className="flex items-center justify-between gap-1">
                <span className="truncate">
                  {action.kind} · {action.startSec.toFixed(1)}s + {action.durationSec.toFixed(1)}s
                </span>
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  aria-label={`Delete ${action.name}`}
                  onClick={() =>
                    updateStoryboard({
                      ...storyboard,
                      actions: storyboard.actions.filter((entry) => entry.id !== action.id),
                    })
                  }
                >
                  <Trash2 className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
          <Slider
            label="Timeline s"
            value={scrubSec}
            min={0}
            max={storyboard.durationSec}
            step={0.05}
            onChange={setScrubSec}
          />
          {scrubSample && (
            <div className="text-xs text-muted-foreground">
              Explode {Math.round(scrubSample.explodeFactor * 100)}%
              {scrubSample.camera &&
                ` · camera ${Math.round(scrubSample.camera.azimuthDeg)}°/${Math.round(scrubSample.camera.elevationDeg)}°`}
              {Object.keys(scrubSample.jointValues).length > 0 &&
                ` · joints ${Object.values(scrubSample.jointValues)
                  .map((values) => values.map((value) => value.toFixed(0)).join('/'))
                  .join(', ')}`}
            </div>
          )}
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={storyboard.trailLines}
              onChange={(event) =>
                updateStoryboard({ ...storyboard, trailLines: event.target.checked })
              }
            />
            Trail lines
          </label>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                if (!scene) return;
                try {
                  const frame = await animationFrame.mutateAsync({
                    document: design,
                    scene,
                    storyboard,
                    timeSec: scrubSec,
                  });
                  setPreview(`data:image/png;base64,${frame.base64}`);
                } catch (error) {
                  onNotice(error instanceof Error ? error.message : 'frame render failed');
                }
              }}
            >
              Preview frame
            </Button>
            {(['mp4', 'webm'] as const).map((format) => (
              <Button
                key={format}
                size="sm"
                onClick={async () => {
                  if (!scene) return;
                  try {
                    const published = await animationPublish.mutateAsync({
                      document: design,
                      scene,
                      storyboard,
                      format,
                    });
                    downloadBase64(published.filename, published.mime, published.base64);
                  } catch (error) {
                    onNotice(error instanceof Error ? error.message : 'publish failed');
                  }
                }}
              >
                <Clapperboard className="size-3.5" /> {format.toUpperCase()}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
