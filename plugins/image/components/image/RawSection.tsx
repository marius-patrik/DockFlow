import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Slider } from '@dockflow/lib/components/ui/slider';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption text-muted-foreground';
// Select/Input wrappers own their border and padding tokens
// (border-input, density heights); callers only size them and state
// the shared --input-radius token (one radius system).
const inputCls = 'w-full rounded-(--input-radius)';

/** One Camera Raw slider row: caption + value over the shared DockFlow
 * Slider (Base UI), whose fill/thumb consume --dockflow-accent. */
function RawSlider({
  label,
  display,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  display: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="grid gap-1">
      <span className={`${labelCls} flex items-baseline justify-between gap-1`}>
        {label}
        <span className="tabular-nums text-foreground">{display}</span>
      </span>
      <Slider
        aria-label={label}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      />
    </div>
  );
}

const SLIDERS = [
  ['exposure', 'Exposure', -5, 5, 0.1],
  ['contrast', 'Contrast', -100, 100, 1],
  ['highlights', 'Highlights', -100, 100, 1],
  ['shadows', 'Shadows', -100, 100, 1],
  ['whites', 'Whites', -100, 100, 1],
  ['blacks', 'Blacks', -100, 100, 1],
  ['texture', 'Texture', -100, 100, 1],
  ['clarity', 'Clarity', -100, 100, 1],
  ['dehaze', 'Dehaze', -100, 100, 1],
  ['vibrance', 'Vibrance', -100, 100, 1],
  ['saturation', 'Saturation', -100, 100, 1],
] as const;
type SliderKey = (typeof SLIDERS)[number][0];

const HDR_CURVES: Record<string, { x: number; y: number }[] | undefined> = {
  linear: undefined,
  's-curve': [
    { x: 0, y: 0 },
    { x: 64, y: 48 },
    { x: 128, y: 128 },
    { x: 192, y: 208 },
    { x: 255, y: 255 },
  ],
  lift: [
    { x: 0, y: 24 },
    { x: 128, y: 150 },
    { x: 255, y: 255 },
  ],
  compress: [
    { x: 0, y: 0 },
    { x: 128, y: 112 },
    { x: 255, y: 224 },
  ],
};

/** Slice 7 panel section: Camera Raw develop (non-destructive, source +
 * settings stored on the layer), local masks, presets/snapshots, and the
 * HDR / Photomerge / focus-stack / stack-statistics merges over visible
 * layers. All pixel work is server-side (image.raw* / merge procedures). */
export function RawSection({
  doc,
  activeLayer,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const onSuccess = { onSuccess: onDone };
  const develop = useMutation(trpc.image.rawDevelop.mutationOptions(onSuccess));
  const reset = useMutation(trpc.image.rawReset.mutationOptions(onSuccess));
  const snapshot = useMutation(trpc.image.rawSnapshot.mutationOptions(onSuccess));
  const savePreset = useMutation(trpc.image.rawSavePreset.mutationOptions(onSuccess));
  const mergeHdr = useMutation(trpc.image.mergeHdr.mutationOptions(onSuccess));
  const photomerge = useMutation(trpc.image.photomerge.mutationOptions(onSuccess));
  const focusStack = useMutation(trpc.image.focusStack.mutationOptions(onSuccess));
  const stackStats = useMutation(trpc.image.stackStatistics.mutationOptions(onSuccess));
  const presets = useQuery(trpc.image.rawPresets.queryOptions({ id: doc.id }));
  const layer = doc.layers.find((l) => l.id === activeLayer);
  const [values, setValues] = useState<Record<SliderKey, number>>({
    exposure: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
    texture: 0,
    clarity: 0,
    dehaze: 0,
    vibrance: 0,
    saturation: 0,
  });
  const [whiteBalance, setWhiteBalance] = useState<
    | 'as-shot'
    | 'auto'
    | 'daylight'
    | 'cloudy'
    | 'shade'
    | 'tungsten'
    | 'fluorescent'
    | 'flash'
    | 'custom'
  >('as-shot');
  const [temperature, setTemperature] = useState(5500);
  const [tint, setTint] = useState(0);
  const [profile, setProfile] = useState<
    'color' | 'monochrome' | 'landscape' | 'portrait' | 'vivid' | 'flat'
  >('color');
  const [maskKind, setMaskKind] = useState<'none' | 'radial' | 'linear' | 'luminance-range'>(
    'none',
  );
  const [maskExposure, setMaskExposure] = useState(1);
  const [hdrAlign, setHdrAlign] = useState(true);
  const [hdrAlignMaxShift, setHdrAlignMaxShift] = useState(24);
  const [hdrDeghost, setHdrDeghost] = useState(true);
  const [hdrDeghostAmount, setHdrDeghostAmount] = useState(100);
  const [hdrDeghostRadius, setHdrDeghostRadius] = useState(4);
  const [hdrReference, setHdrReference] = useState(-1);
  const [hdrExposure, setHdrExposure] = useState(0);
  const [hdrGamma, setHdrGamma] = useState(1);
  const [hdrDetail, setHdrDetail] = useState(20);
  const [hdrShadow, setHdrShadow] = useState(0);
  const [hdrHighlight, setHdrHighlight] = useState(0);
  const [hdrVibrance, setHdrVibrance] = useState(15);
  const [hdrSaturation, setHdrSaturation] = useState(0);
  const [hdrCurve, setHdrCurve] = useState<'linear' | 's-curve' | 'lift' | 'compress'>('linear');
  const [hdrCompleteInAcr, setHdrCompleteInAcr] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetSubmitted, setPresetSubmitted] = useState(false);
  const presetErrors = presetSubmitted
    ? validateRequiredText(
        [{ fieldId: 'image-raw-preset-name', label: 'Preset name', value: presetName }],
        t('formFieldRequired'),
      )
    : [];
  const submitPreset = () => {
    setPresetSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'image-raw-preset-name', label: 'Preset name', value: presetName }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    savePreset.mutate({ id: doc.id, name: presetName.trim(), settings });
  };
  const visibleIds = doc.layers.filter((l) => l.visible).map((l) => l.id);
  const settings = { ...values, whiteBalance, temperature, tint, profile };
  const masks =
    maskKind === 'none'
      ? []
      : [
          {
            kind: maskKind,
            feather: 60,
            x0: doc.width / 2,
            y0: doc.height / 2,
            x1: doc.width,
            y1: doc.height,
            radiusX: doc.width / 3,
            radiusY: doc.height / 3,
            luminance: 50,
            range: 40,
            settings: { exposure: maskExposure },
          },
        ];
  return (
    <div className="space-y-2 border-t pt-2">
      <div className="text-xs font-semibold">Camera Raw &amp; Merge</div>
      {layer?.rawSettings ? (
        <div className={labelCls}>
          Developed layer — sliders re-render from the untouched source
          {layer.rawFloatSource ? ' (float HDR radiance master)' : ''}.
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-1">
        <label className={labelCls}>
          Profile
          <ChoiceSelect
            className={inputCls}
            value={profile}
            onValueChange={(e) => setProfile(e as typeof profile)}
          >
            {['color', 'monochrome', 'landscape', 'portrait', 'vivid', 'flat'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className={labelCls}>
          White balance
          <ChoiceSelect
            className={inputCls}
            value={whiteBalance}
            onValueChange={(e) => setWhiteBalance(e as typeof whiteBalance)}
          >
            {[
              'as-shot',
              'auto',
              'daylight',
              'cloudy',
              'shade',
              'tungsten',
              'fluorescent',
              'flash',
              'custom',
            ].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <RawSlider
          label="Temperature"
          display={`${temperature}K`}
          value={temperature}
          min={2000}
          max={12000}
          step={50}
          onChange={(next) => {
            setTemperature(next);
            setWhiteBalance('custom');
          }}
        />
        <RawSlider
          label="Tint"
          display={String(tint)}
          value={tint}
          min={-150}
          max={150}
          onChange={setTint}
        />
      </div>
      {SLIDERS.map(([key, label, min, max, step]) => (
        <RawSlider
          key={key}
          label={label}
          display={String(values[key])}
          value={values[key]}
          min={min}
          max={max}
          step={step}
          onChange={(next) => setValues({ ...values, [key]: next })}
        />
      ))}
      <div className="grid grid-cols-2 gap-1">
        <label className={labelCls}>
          Local mask
          <ChoiceSelect
            className={inputCls}
            value={maskKind}
            onValueChange={(e) => setMaskKind(e as typeof maskKind)}
          >
            <option value="none">none</option>
            <option value="radial">radial gradient</option>
            <option value="linear">linear gradient</option>
            <option value="luminance-range">luminance range</option>
          </ChoiceSelect>
        </label>
        <RawSlider
          label="Mask exposure"
          display={String(maskExposure)}
          value={maskExposure}
          min={-3}
          max={3}
          step={0.1}
          onChange={setMaskExposure}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          disabled={!activeLayer || develop.isPending}
          onClick={() =>
            activeLayer && develop.mutate({ id: doc.id, layerId: activeLayer, settings, masks })
          }
        >
          Develop
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!activeLayer}
          onClick={() =>
            activeLayer &&
            develop.mutate({ id: doc.id, layerId: activeLayer, settings, masks, asNewLayer: true })
          }
        >
          As new layer
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!activeLayer}
          onClick={() => activeLayer && reset.mutate({ id: doc.id, layerId: activeLayer })}
        >
          Reset
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!activeLayer}
          onClick={() =>
            activeLayer &&
            snapshot.mutate({
              id: doc.id,
              layerId: activeLayer,
              name: `Snapshot ${new Date().toLocaleTimeString(getAccountLocale().locale, { timeZone: getAccountLocale().timeZone })}`,
            })
          }
        >
          Snapshot
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {(presets.data ?? []).map((preset) => (
          <Button
            key={preset.id}
            size="sm"
            variant="outline"
            disabled={!activeLayer}
            onClick={() =>
              activeLayer &&
              develop.mutate({
                id: doc.id,
                layerId: activeLayer,
                settings: preset.settings,
                masks: [],
              })
            }
          >
            {preset.name}
          </Button>
        ))}
      </div>
      <FormErrorSummary errors={presetErrors} />
      <div className="flex items-end gap-1">
        <label className="grid flex-1 gap-0.5" htmlFor="image-raw-preset-name">
          <span className={labelCls}>
            Preset name
            <RequiredMark />
          </span>
          <Input
            id="image-raw-preset-name"
            className={inputCls}
            placeholder="Preset name"
            aria-required
            aria-invalid={presetErrors[0] ? true : undefined}
            aria-describedby={presetErrors[0] ? 'image-raw-preset-name-error' : undefined}
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitPreset()}
          />
          {presetErrors[0] ? (
            <span id="image-raw-preset-name-error" className="text-xs text-destructive">
              {presetErrors[0].message}
            </span>
          ) : null}
        </label>
        <Button size="sm" variant="outline" disabled={savePreset.isPending} onClick={submitPreset}>
          Save preset
        </Button>
      </div>
      <div className={labelCls}>
        Merges use the {visibleIds.length} visible layer{visibleIds.length === 1 ? '' : 's'}.
      </div>
      <div className="grid grid-cols-2 gap-1">
        <label className={`${labelCls} flex items-center gap-1`}>
          <Checkbox checked={hdrAlign} onCheckedChange={(e) => setHdrAlign(e)} />
          Align HDR brackets
        </label>
        <label className={`${labelCls} flex items-center gap-1`}>
          <Checkbox checked={hdrDeghost} onCheckedChange={(e) => setHdrDeghost(e)} />
          Remove ghosts
        </label>
        <RawSlider
          label="Max align shift"
          display={`${hdrAlignMaxShift}px`}
          value={hdrAlignMaxShift}
          min={0}
          max={128}
          onChange={setHdrAlignMaxShift}
        />
        <RawSlider
          label="Deghost amount"
          display={`${hdrDeghostAmount}%`}
          value={hdrDeghostAmount}
          min={0}
          max={100}
          onChange={setHdrDeghostAmount}
        />
        <RawSlider
          label="Deghost feather"
          display={`${hdrDeghostRadius}px`}
          value={hdrDeghostRadius}
          min={0}
          max={32}
          onChange={setHdrDeghostRadius}
        />
        <label className={labelCls}>
          Deghost reference
          <ChoiceSelect
            className={inputCls}
            value={hdrReference}
            onValueChange={(e) => setHdrReference(Number(e))}
          >
            <option value={-1}>auto (closest to 0 EV)</option>
            {doc.layers
              .filter((l) => l.visible)
              .map((l, i) => (
                <option key={l.id} value={i}>
                  {l.name}
                </option>
              ))}
          </ChoiceSelect>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {(
          [
            ['HDR exposure', hdrExposure, setHdrExposure, -5, 5, 0.1],
            ['HDR gamma', hdrGamma, setHdrGamma, 0.2, 3, 0.05],
            ['HDR detail', hdrDetail, setHdrDetail, -100, 100, 1],
            ['HDR shadow', hdrShadow, setHdrShadow, -100, 100, 1],
            ['HDR highlight', hdrHighlight, setHdrHighlight, -100, 100, 1],
            ['HDR vibrance', hdrVibrance, setHdrVibrance, -100, 100, 1],
            ['HDR saturation', hdrSaturation, setHdrSaturation, -100, 100, 1],
          ] as const
        ).map(([label, value, set, min, max, step]) => (
          <RawSlider
            key={label}
            label={label}
            display={String(value)}
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={set}
          />
        ))}
        <label className={labelCls}>
          HDR toning curve
          <ChoiceSelect
            className={inputCls}
            value={hdrCurve}
            onValueChange={(e) => setHdrCurve(e as typeof hdrCurve)}
          >
            <option value="linear">linear</option>
            <option value="s-curve">S-curve</option>
            <option value="lift">lift shadows</option>
            <option value="compress">compress highlights</option>
          </ChoiceSelect>
        </label>
        <label className={`${labelCls} flex items-center gap-1`}>
          <Checkbox checked={hdrCompleteInAcr} onCheckedChange={(e) => setHdrCompleteInAcr(e)} />
          Complete toning in Camera Raw
        </label>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={visibleIds.length < 2}
          onClick={() =>
            mergeHdr.mutate({
              id: doc.id,
              layerIds: visibleIds,
              align: hdrAlign,
              alignMaxShift: hdrAlignMaxShift,
              deghost: hdrDeghost,
              deghostAmount: hdrDeghostAmount,
              deghostRadius: hdrDeghostRadius,
              ...(hdrReference >= 0 ? { deghostReferenceIndex: hdrReference } : {}),
              exposure: hdrExposure,
              gamma: hdrGamma,
              detail: hdrDetail,
              shadow: hdrShadow,
              highlight: hdrHighlight,
              vibrance: hdrVibrance,
              saturation: hdrSaturation,
              ...(HDR_CURVES[hdrCurve] ? { curvePoints: HDR_CURVES[hdrCurve] } : {}),
              completeInAcr: hdrCompleteInAcr,
            })
          }
        >
          Merge to HDR
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={visibleIds.length < 2}
          onClick={() =>
            photomerge.mutate({ id: doc.id, layerIds: visibleIds, contentAwareFill: true })
          }
        >
          Photomerge
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={visibleIds.length < 2}
          onClick={() => focusStack.mutate({ id: doc.id, layerIds: visibleIds })}
        >
          Focus stack
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={visibleIds.length < 1}
          onClick={() => stackStats.mutate({ id: doc.id, layerIds: visibleIds, mode: 'median' })}
        >
          Stack median
        </Button>
      </div>
    </div>
  );
}
