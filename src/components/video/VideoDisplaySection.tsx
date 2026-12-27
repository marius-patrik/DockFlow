import { Monitor, PictureInPicture2, RotateCw, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ASPECT_PRESETS,
  COLOUR_SPACES,
  CROP_PRESETS,
  DEFAULT_DISPLAY,
  DEFAULT_EFFECTS,
  DEINTERLACE_MODES,
  type DeinterlaceMode,
  type DisplayScope,
  type DisplayState,
  type EffectsState,
  FIT_MODES,
  normalizeDisplay,
  normalizeEffects,
  parseAspectRatio,
  SCOPE_OVERLAYS,
  stepZoom,
  TONE_MAP_CURVES,
  type WindowPrefs,
  ZOOM_PRESETS,
} from '@/lib/video-display';

export interface VideoAdjustmentsState {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  hue: number;
}

const selectClass = 'h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs';
const labelClass = 'flex items-center justify-between gap-2 text-xs text-muted-foreground';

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
      <span className="w-10 text-right tabular-nums">{value.toFixed(step < 0.1 ? 2 : 1)}</span>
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

/**
 * Video slice 11 sidebar section (parity §8 display & adjustments +
 * §9 window): aspect/crop/zoom/fit/rotate/flip apply live on the
 * playback surface; adjustments + named effects + overlays are server
 * filters applied by reopening at position. Persistence scope
 * (global vs per-file) and window behaviour live here too.
 */
export function VideoDisplaySection({
  display,
  effects,
  adjustments,
  deinterlace,
  scope,
  windowPrefs,
  onDisplay,
  onApplyEffects,
  onScope,
  onWindowPrefs,
  onFullscreen,
  onPip,
}: {
  display: DisplayState;
  effects: EffectsState;
  adjustments: VideoAdjustmentsState;
  deinterlace: DeinterlaceMode;
  scope: DisplayScope;
  windowPrefs: WindowPrefs;
  onDisplay: (display: DisplayState) => void;
  onApplyEffects: (
    effects: EffectsState,
    adjustments: VideoAdjustmentsState,
    deinterlace: DeinterlaceMode,
  ) => void;
  onScope: (scope: DisplayScope) => void;
  onWindowPrefs: (prefs: WindowPrefs) => void;
  onFullscreen: () => void;
  onPip: () => void;
}) {
  const [draftEffects, setDraftEffects] = useState<EffectsState | null>(null);
  const [draftAdjustments, setDraftAdjustments] = useState<VideoAdjustmentsState | null>(null);
  const [draftDeinterlace, setDraftDeinterlace] = useState<DeinterlaceMode | null>(null);
  const [customAspect, setCustomAspect] = useState('');
  const [customCrop, setCustomCrop] = useState('');
  const fx = draftEffects ?? effects;
  const adj = draftAdjustments ?? adjustments;
  const deint = draftDeinterlace ?? deinterlace;
  const dirty = draftEffects !== null || draftAdjustments !== null || draftDeinterlace !== null;
  const setFx = (patch: Partial<EffectsState>) =>
    setDraftEffects(normalizeEffects({ ...fx, ...patch }));
  const setOverlay = (patch: Partial<EffectsState['overlay']>) =>
    setFx({ overlay: { ...fx.overlay, ...patch } });
  const setAdj = (patch: Partial<VideoAdjustmentsState>) =>
    setDraftAdjustments({ ...adj, ...patch });
  const gamut =
    typeof window !== 'undefined' && window.matchMedia('(color-gamut: rec2020)').matches
      ? 'Display gamut: Rec.2020 capable'
      : typeof window !== 'undefined' && window.matchMedia('(color-gamut: p3)').matches
        ? 'Display gamut: Display P3'
        : 'Display gamut: sRGB';

  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Monitor className="size-3.5" /> Display &amp; effects
      </h3>

      <label className={labelClass}>
        <span className="w-24 shrink-0">Aspect ratio</span>
        <select
          className={selectClass}
          value={display.aspect}
          aria-label="Aspect ratio"
          onChange={(event) =>
            onDisplay(
              normalizeDisplay({
                ...display,
                aspect: event.target.value as DisplayState['aspect'],
              }),
            )
          }
        >
          {ASPECT_PRESETS.map((preset) => (
            <option key={preset} value={preset}>
              {preset}
            </option>
          ))}
        </select>
      </label>
      {display.aspect === 'custom' ? (
        <div className="flex gap-1">
          <Input
            value={customAspect}
            onChange={(event) => setCustomAspect(event.target.value)}
            placeholder="e.g. 2.39:1"
            aria-label="Custom aspect ratio"
            className="h-8 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const ratio = parseAspectRatio(customAspect);
              if (ratio) onDisplay({ ...display, customAspect: ratio });
            }}
          >
            Set
          </Button>
        </div>
      ) : null}
      <label className={labelClass}>
        <span className="w-24 shrink-0">Crop</span>
        <select
          className={selectClass}
          value={display.crop}
          aria-label="Crop"
          onChange={(event) =>
            onDisplay(
              normalizeDisplay({
                ...display,
                crop: event.target.value as DisplayState['crop'],
                cropRect: null,
              }),
            )
          }
        >
          {CROP_PRESETS.map((preset) => (
            <option key={preset} value={preset}>
              {preset}
            </option>
          ))}
        </select>
      </label>
      {display.crop === 'custom' ? (
        <div className="flex gap-1">
          <Input
            value={customCrop}
            onChange={(event) => setCustomCrop(event.target.value)}
            placeholder="e.g. 2.39:1"
            aria-label="Custom crop ratio"
            className="h-8 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const ratio = parseAspectRatio(customCrop);
              if (ratio) onDisplay({ ...display, customCrop: ratio });
            }}
          >
            Set
          </Button>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-1">
        <Slider
          label="Crop X %"
          value={Math.round((display.cropRect?.x ?? 0) * 100)}
          min={0}
          max={90}
          step={1}
          onChange={(value) =>
            onDisplay(
              normalizeDisplay({
                ...display,
                cropRect: {
                  x: value / 100,
                  y: display.cropRect?.y ?? 0,
                  width: display.cropRect?.width ?? 0.8,
                  height: display.cropRect?.height ?? 0.8,
                },
              }),
            )
          }
        />
        <Slider
          label="Crop Y %"
          value={Math.round((display.cropRect?.y ?? 0) * 100)}
          min={0}
          max={90}
          step={1}
          onChange={(value) =>
            onDisplay(
              normalizeDisplay({
                ...display,
                cropRect: {
                  x: display.cropRect?.x ?? 0,
                  y: value / 100,
                  width: display.cropRect?.width ?? 0.8,
                  height: display.cropRect?.height ?? 0.8,
                },
              }),
            )
          }
        />
        <Slider
          label="Crop W %"
          value={Math.round((display.cropRect?.width ?? 100) * 100) / 100}
          min={10}
          max={100}
          step={1}
          onChange={(value) =>
            onDisplay(
              normalizeDisplay({
                ...display,
                cropRect: {
                  x: display.cropRect?.x ?? 0,
                  y: display.cropRect?.y ?? 0,
                  width: value / 100,
                  height: display.cropRect?.height ?? 1,
                },
              }),
            )
          }
        />
        <Slider
          label="Crop H %"
          value={Math.round((display.cropRect?.height ?? 1) * 100)}
          min={10}
          max={100}
          step={1}
          onChange={(value) =>
            onDisplay(
              normalizeDisplay({
                ...display,
                cropRect: {
                  x: display.cropRect?.x ?? 0,
                  y: display.cropRect?.y ?? 0,
                  width: display.cropRect?.width ?? 1,
                  height: value / 100,
                },
              }),
            )
          }
        />
      </div>
      {display.cropRect ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => onDisplay({ ...display, cropRect: null })}
        >
          Clear interactive crop
        </Button>
      ) : null}

      <label className={labelClass}>
        <span className="w-24 shrink-0">Fit mode</span>
        <select
          className={selectClass}
          value={display.fit}
          aria-label="Fit mode"
          onChange={(event) =>
            onDisplay(
              normalizeDisplay({ ...display, fit: event.target.value as DisplayState['fit'] }),
            )
          }
        >
          {FIT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-1">
        <span className="w-24 shrink-0 text-xs text-muted-foreground">Zoom</span>
        {ZOOM_PRESETS.map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant={display.zoom === preset ? 'default' : 'outline'}
            onClick={() => onDisplay({ ...display, zoom: preset })}
          >
            {preset === 0.5 ? '1:2' : preset === 1 ? '1:1' : '2:1'}
          </Button>
        ))}
        <Button size="sm" variant="outline" onClick={() => onDisplay(stepZoom(display, -1))}>
          −
        </Button>
        <Button size="sm" variant="outline" onClick={() => onDisplay(stepZoom(display, 1))}>
          +
        </Button>
        <span className="text-xs tabular-nums">{display.zoom.toFixed(2)}×</span>
      </div>
      <Slider
        label="Pan X"
        value={display.panX}
        min={-1}
        max={1}
        step={0.05}
        onChange={(value) => onDisplay({ ...display, panX: value })}
      />
      <Slider
        label="Pan Y"
        value={display.panY}
        min={-1}
        max={1}
        step={0.05}
        onChange={(value) => onDisplay({ ...display, panY: value })}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onDisplay({
              ...display,
              rotation: ((display.rotation + 90) % 360) as DisplayState['rotation'],
            })
          }
        >
          <RotateCw className="size-3.5" /> Rotate {display.rotation}°
        </Button>
        <Button
          size="sm"
          variant={display.flipHorizontal ? 'default' : 'outline'}
          onClick={() => onDisplay({ ...display, flipHorizontal: !display.flipHorizontal })}
        >
          Flip H
        </Button>
        <Button
          size="sm"
          variant={display.flipVertical ? 'default' : 'outline'}
          onClick={() => onDisplay({ ...display, flipVertical: !display.flipVertical })}
        >
          Flip V
        </Button>
        <Button size="sm" variant="outline" onClick={() => onDisplay(DEFAULT_DISPLAY)}>
          Reset display
        </Button>
      </div>

      <h4 className="flex items-center gap-1 pt-1 text-xs font-semibold text-muted-foreground">
        <SlidersHorizontal className="size-3.5" /> Adjustments &amp; effects (server)
      </h4>
      <Slider
        label="Brightness"
        value={adj.brightness}
        min={-1}
        max={1}
        step={0.05}
        onChange={(v) => setAdj({ brightness: v })}
      />
      <Slider
        label="Contrast"
        value={adj.contrast}
        min={0}
        max={2}
        step={0.05}
        onChange={(v) => setAdj({ contrast: v })}
      />
      <Slider
        label="Saturation"
        value={adj.saturation}
        min={0}
        max={3}
        step={0.05}
        onChange={(v) => setAdj({ saturation: v })}
      />
      <Slider
        label="Gamma"
        value={adj.gamma}
        min={0.1}
        max={3}
        step={0.05}
        onChange={(v) => setAdj({ gamma: v })}
      />
      <Slider
        label="Hue"
        value={adj.hue}
        min={-180}
        max={180}
        step={1}
        onChange={(v) => setAdj({ hue: v })}
      />
      <Slider
        label="Sharpen"
        value={fx.sharpen}
        min={0}
        max={2}
        step={0.1}
        onChange={(v) => setFx({ sharpen: v })}
      />
      <Slider
        label="Blur"
        value={fx.blur}
        min={0}
        max={20}
        step={0.5}
        onChange={(v) => setFx({ blur: v })}
      />
      <Slider
        label="Film grain"
        value={fx.grain}
        min={0}
        max={100}
        step={1}
        onChange={(v) => setFx({ grain: v })}
      />
      <Slider
        label="Sepia"
        value={fx.sepia}
        min={0}
        max={1}
        step={0.05}
        onChange={(v) => setFx({ sepia: v })}
      />
      <Slider
        label="Posterize"
        value={fx.posterize}
        min={0}
        max={32}
        step={1}
        onChange={(v) => setFx({ posterize: v < 2 ? 0 : v })}
      />
      <Slider
        label="Threshold"
        value={fx.threshold}
        min={0}
        max={254}
        step={1}
        onChange={(v) => setFx({ threshold: v })}
      />
      <Slider
        label="Motion blur"
        value={fx.motionBlur}
        min={0}
        max={16}
        step={1}
        onChange={(v) => setFx({ motionBlur: v < 2 ? 0 : v })}
      />
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        <Toggle label="Invert" checked={fx.invert} onChange={(v) => setFx({ invert: v })} />
        <Toggle label="Gradient" checked={fx.gradient} onChange={(v) => setFx({ gradient: v })} />
        <Toggle
          label="Edge detect"
          checked={fx.edgeDetect}
          onChange={(v) => setFx({ edgeDetect: v })}
        />
        <Toggle label="Emboss" checked={fx.emboss} onChange={(v) => setFx({ emboss: v })} />
        <Toggle label="Water" checked={fx.water} onChange={(v) => setFx({ water: v })} />
        <Toggle label="Mirror" checked={fx.mirror} onChange={(v) => setFx({ mirror: v })} />
        <Toggle
          label="Kaleidoscope"
          checked={fx.kaleidoscope}
          onChange={(v) => setFx({ kaleidoscope: v })}
        />
        <Toggle
          label="Psychedelic"
          checked={fx.psychedelic}
          onChange={(v) => setFx({ psychedelic: v })}
        />
        <Toggle label="Puzzle" checked={fx.puzzle} onChange={(v) => setFx({ puzzle: v })} />
        <Toggle
          label="Chroma key"
          checked={fx.chromaKeyEnabled}
          onChange={(v) => setFx({ chromaKeyEnabled: v })}
        />
      </div>
      {fx.chromaKeyEnabled ? (
        <>
          <label className={labelClass}>
            <span className="w-24 shrink-0">Key colour</span>
            <input
              type="color"
              value={fx.chromaKeyColour}
              aria-label="Chroma key colour"
              onChange={(event) => setFx({ chromaKeyColour: event.target.value })}
            />
          </label>
          <Slider
            label="Tolerance"
            value={fx.chromaKeyTolerance}
            min={0.01}
            max={1}
            step={0.01}
            onChange={(v) => setFx({ chromaKeyTolerance: v })}
          />
          <Slider
            label="Blend"
            value={fx.chromaKeyBlend}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setFx({ chromaKeyBlend: v })}
          />
        </>
      ) : null}

      <label className={labelClass}>
        <span className="w-24 shrink-0">Deinterlace</span>
        <select
          className={selectClass}
          value={deint}
          aria-label="Deinterlace mode"
          onChange={(event) => setDraftDeinterlace(event.target.value as DeinterlaceMode)}
        >
          {DEINTERLACE_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode}
            </option>
          ))}
        </select>
      </label>
      <Toggle
        label="Inverse telecine (detelecine)"
        checked={fx.detelecine}
        onChange={(v) => setFx({ detelecine: v })}
      />
      <Slider
        label="Frame rate"
        value={fx.frameRate}
        min={0}
        max={120}
        step={1}
        onChange={(v) => setFx({ frameRate: v })}
      />
      <Toggle
        label="Motion interpolation"
        checked={fx.motionInterpolate}
        onChange={(v) => setFx({ motionInterpolate: v })}
      />
      <label className={labelClass}>
        <span className="w-24 shrink-0">HDR tone map</span>
        <select
          className={selectClass}
          value={fx.toneMap}
          aria-label="HDR tone mapping curve"
          onChange={(event) => setFx({ toneMap: event.target.value as EffectsState['toneMap'] })}
        >
          {TONE_MAP_CURVES.map((curve) => (
            <option key={curve} value={curve}>
              {curve}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        <span className="w-24 shrink-0">Colour space</span>
        <select
          className={selectClass}
          value={fx.colourSpace}
          aria-label="Colour space conversion"
          onChange={(event) =>
            setFx({ colourSpace: event.target.value as EffectsState['colourSpace'] })
          }
        >
          {COLOUR_SPACES.map((space) => (
            <option key={space} value={space}>
              {space}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-muted-foreground">{gamut}; ICC profile follows the browser.</p>

      <h4 className="pt-1 text-xs font-semibold text-muted-foreground">Overlays</h4>
      <Input
        value={fx.overlay.logoPath}
        onChange={(event) => setOverlay({ logoPath: event.target.value })}
        placeholder="Logo/watermark workspace image path"
        aria-label="Logo overlay path"
        className="h-8 text-xs"
      />
      <div className="flex gap-1">
        <select
          className={selectClass}
          value={fx.overlay.logoPosition}
          aria-label="Logo position"
          onChange={(event) =>
            setOverlay({
              logoPosition: event.target.value as EffectsState['overlay']['logoPosition'],
            })
          }
        >
          {['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'].map((position) => (
            <option key={position} value={position}>
              {position}
            </option>
          ))}
        </select>
      </div>
      <Slider
        label="Logo opacity"
        value={fx.overlay.logoOpacity}
        min={0}
        max={1}
        step={0.05}
        onChange={(v) => setOverlay({ logoOpacity: v })}
      />
      <Input
        value={fx.overlay.marqueeText}
        onChange={(event) => setOverlay({ marqueeText: event.target.value })}
        placeholder="Text overlay / marquee"
        aria-label="Marquee text"
        className="h-8 text-xs"
      />
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        <Toggle
          label="Marquee scroll"
          checked={fx.overlay.marqueeScroll}
          onChange={(v) => setOverlay({ marqueeScroll: v })}
        />
        <Toggle
          label="Timecode"
          checked={fx.overlay.timecode}
          onChange={(v) => setOverlay({ timecode: v })}
        />
      </div>
      <Slider
        label="Marquee size"
        value={fx.overlay.marqueeFontSize}
        min={10}
        max={96}
        step={1}
        onChange={(v) => setOverlay({ marqueeFontSize: v })}
      />
      <label className={labelClass}>
        <span className="w-24 shrink-0">Scope overlay</span>
        <select
          className={selectClass}
          value={fx.overlay.scope}
          aria-label="Scope overlay"
          onChange={(event) =>
            setOverlay({ scope: event.target.value as EffectsState['overlay']['scope'] })
          }
        >
          {SCOPE_OVERLAYS.map((scopeOption) => (
            <option key={scopeOption} value={scopeOption}>
              {scopeOption}
            </option>
          ))}
        </select>
      </label>

      <div className="flex gap-1">
        <Button
          size="sm"
          className="flex-1"
          disabled={!dirty}
          onClick={() => {
            onApplyEffects(fx, adj, deint);
            setDraftEffects(null);
            setDraftAdjustments(null);
            setDraftDeinterlace(null);
          }}
        >
          Apply effects
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const resetAdj = { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 };
            setDraftEffects(DEFAULT_EFFECTS);
            setDraftAdjustments(resetAdj);
            setDraftDeinterlace('off');
            onApplyEffects(DEFAULT_EFFECTS, resetAdj, 'off');
            setDraftEffects(null);
            setDraftAdjustments(null);
            setDraftDeinterlace(null);
          }}
        >
          Reset all
        </Button>
      </div>
      <label className={labelClass}>
        <span className="w-24 shrink-0">Persist</span>
        <select
          className={selectClass}
          value={scope}
          aria-label="Display persistence scope"
          onChange={(event) => onScope(event.target.value as DisplayScope)}
        >
          <option value="global">Globally</option>
          <option value="per-file">Per file</option>
        </select>
      </label>

      <h4 className="pt-1 text-xs font-semibold text-muted-foreground">Window</h4>
      <div className="flex gap-1">
        <Button size="sm" variant="outline" className="flex-1" onClick={onFullscreen}>
          Fullscreen
        </Button>
        <Button size="sm" variant="outline" className="flex-1" onClick={onPip}>
          <PictureInPicture2 className="size-3.5" /> PiP
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        <Toggle
          label="Mini-player"
          checked={windowPrefs.miniPlayer}
          onChange={(v) => onWindowPrefs({ ...windowPrefs, miniPlayer: v })}
        />
        <Toggle
          label="Minimal view"
          checked={windowPrefs.minimal}
          onChange={(v) => onWindowPrefs({ ...windowPrefs, minimal: v })}
        />
        <Toggle
          label="Pause when hidden"
          checked={windowPrefs.pauseWhenHidden}
          onChange={(v) => onWindowPrefs({ ...windowPrefs, pauseWhenHidden: v })}
        />
        <Toggle
          label="Background playback"
          checked={windowPrefs.backgroundPlayback}
          onChange={(v) => onWindowPrefs({ ...windowPrefs, backgroundPlayback: v })}
        />
        <Toggle
          label="Wake lock"
          checked={windowPrefs.wakeLock}
          onChange={(v) => onWindowPrefs({ ...windowPrefs, wakeLock: v })}
        />
        <Toggle
          label="Cursor auto-hide"
          checked={windowPrefs.cursorAutoHide}
          onChange={(v) => onWindowPrefs({ ...windowPrefs, cursorAutoHide: v })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Always-on-top and chosen-display fullscreen are Tauri/native; on web use PiP or the floating
        panel window.
      </p>
    </section>
  );
}
