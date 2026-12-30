import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'w-full rounded border bg-transparent px-1 py-0.5 text-xs';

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
  const trpc = getImageHost().useImageApi();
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
          <select
            className={inputCls}
            value={profile}
            onChange={(e) => setProfile(e.target.value as typeof profile)}
          >
            {['color', 'monochrome', 'landscape', 'portrait', 'vivid', 'flat'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          White balance
          <select
            className={inputCls}
            value={whiteBalance}
            onChange={(e) => setWhiteBalance(e.target.value as typeof whiteBalance)}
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
          </select>
        </label>
        <label className={labelCls}>
          Temperature {temperature}K
          <input
            type="range"
            min={2000}
            max={12000}
            step={50}
            value={temperature}
            onChange={(e) => {
              setTemperature(Number(e.target.value));
              setWhiteBalance('custom');
            }}
            className="w-full"
          />
        </label>
        <label className={labelCls}>
          Tint {tint}
          <input
            type="range"
            min={-150}
            max={150}
            value={tint}
            onChange={(e) => setTint(Number(e.target.value))}
            className="w-full"
          />
        </label>
      </div>
      {SLIDERS.map(([key, label, min, max, step]) => (
        <label key={key} className={`${labelCls} block`}>
          {label} {values[key]}
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={values[key]}
            onChange={(e) => setValues({ ...values, [key]: Number(e.target.value) })}
            className="w-full"
          />
        </label>
      ))}
      <div className="grid grid-cols-2 gap-1">
        <label className={labelCls}>
          Local mask
          <select
            className={inputCls}
            value={maskKind}
            onChange={(e) => setMaskKind(e.target.value as typeof maskKind)}
          >
            <option value="none">none</option>
            <option value="radial">radial gradient</option>
            <option value="linear">linear gradient</option>
            <option value="luminance-range">luminance range</option>
          </select>
        </label>
        <label className={labelCls}>
          Mask exposure {maskExposure}
          <input
            type="range"
            min={-3}
            max={3}
            step={0.1}
            value={maskExposure}
            onChange={(e) => setMaskExposure(Number(e.target.value))}
            className="w-full"
          />
        </label>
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
          <input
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
          <input
            type="checkbox"
            checked={hdrAlign}
            onChange={(e) => setHdrAlign(e.target.checked)}
          />
          Align HDR brackets
        </label>
        <label className={`${labelCls} flex items-center gap-1`}>
          <input
            type="checkbox"
            checked={hdrDeghost}
            onChange={(e) => setHdrDeghost(e.target.checked)}
          />
          Remove ghosts
        </label>
        <label className={labelCls}>
          Max align shift {hdrAlignMaxShift}px
          <input
            type="range"
            min={0}
            max={128}
            step={1}
            value={hdrAlignMaxShift}
            onChange={(e) => setHdrAlignMaxShift(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className={labelCls}>
          Deghost amount {hdrDeghostAmount}%
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={hdrDeghostAmount}
            onChange={(e) => setHdrDeghostAmount(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className={labelCls}>
          Deghost feather {hdrDeghostRadius}px
          <input
            type="range"
            min={0}
            max={32}
            step={1}
            value={hdrDeghostRadius}
            onChange={(e) => setHdrDeghostRadius(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className={labelCls}>
          Deghost reference
          <select
            className={inputCls}
            value={hdrReference}
            onChange={(e) => setHdrReference(Number(e.target.value))}
          >
            <option value={-1}>auto (closest to 0 EV)</option>
            {doc.layers
              .filter((l) => l.visible)
              .map((l, i) => (
                <option key={l.id} value={i}>
                  {l.name}
                </option>
              ))}
          </select>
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
          <label key={label} className={labelCls}>
            {label} {value}
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={(e) => set(Number(e.target.value))}
              className="w-full"
            />
          </label>
        ))}
        <label className={labelCls}>
          HDR toning curve
          <select
            className={inputCls}
            value={hdrCurve}
            onChange={(e) => setHdrCurve(e.target.value as typeof hdrCurve)}
          >
            <option value="linear">linear</option>
            <option value="s-curve">S-curve</option>
            <option value="lift">lift shadows</option>
            <option value="compress">compress highlights</option>
          </select>
        </label>
        <label className={`${labelCls} flex items-center gap-1`}>
          <input
            type="checkbox"
            checked={hdrCompleteInAcr}
            onChange={(e) => setHdrCompleteInAcr(e.target.checked)}
          />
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
