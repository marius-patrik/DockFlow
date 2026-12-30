/** Part 1 of 3 — split from ../AppearancePanel.tsx; entry re-exports all parts. */

import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useId } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WIDTH_PROFILES } from '@/lib/illustrator/brushes';
import type { HarmonyRule } from '@/lib/illustrator/colour';
import { contrastRatio } from '@/lib/illustrator/colour-contrast-ratio';
import { hexToCmyk } from '@/lib/illustrator/hex-to-cmyk';
import { hexToHsb } from '@/lib/illustrator/hex-to-hsb';
import { hexToLab } from '@/lib/illustrator/hex-to-lab';
import {
  type AppearanceItem,
  type BlendMode,
  type Paint,
  type Swatch,
  solidPaint,
  type VectorDocument,
} from '@/lib/illustrator/model';
import { paintBaseColor } from '@/lib/illustrator/paint-base-color';
import { GradientEditor } from '../GradientEditor';
import { PatternEditor } from '../PatternEditor';

export const BLEND_MODES: BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'difference',
  'hue',
  'saturation',
  'color',
  'luminosity',
];
export const HARMONY_RULES: HarmonyRule[] = [
  'complementary',
  'analogous',
  'monochromatic',
  'triad',
  'tetrad',
  'shades',
];

export function PaintPreview({ paint, swatches }: { paint: Paint; swatches: Swatch[] }) {
  let background = 'transparent';
  if (paint.type === 'solid') background = paintBaseColor(paint, swatches) ?? 'transparent';
  else if (paint.type === 'gradient') {
    const stops = paint.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
    background =
      paint.gradientType === 'linear'
        ? `linear-gradient(${paint.angle + 90}deg, ${stops})`
        : paint.gradientType === 'radial'
          ? `radial-gradient(circle, ${stops})`
          : `linear-gradient(135deg, ${stops})`;
  } else if (paint.type === 'pattern') {
    background = `repeating-linear-gradient(45deg, ${paint.foreground} 0 4px, ${paint.background ?? 'transparent'} 4px 8px)`;
  }
  return (
    <span
      className="size-6 shrink-0 rounded border border-border"
      style={{
        background:
          paint.type === 'none'
            ? 'linear-gradient(to top right, transparent 46%, #e03131 46%, #e03131 54%, transparent 54%)'
            : background,
      }}
    />
  );
}

export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        className="h-7 w-16 px-1 text-xs"
        value={Math.round(value * 100) / 100}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={onChange}
      />
    </label>
  );
}

export function PaintEditor({
  paint,
  swatches,
  isStroke,
  onChange,
}: {
  paint: Paint;
  swatches: Swatch[];
  isStroke?: boolean;
  onChange: (paint: Paint) => void;
}) {
  return (
    <div className="space-y-2">
      <fieldset className="flex gap-1" aria-label="Paint type">
        {(['solid', 'gradient', 'pattern', 'none'] as const).map((type) => (
          <Button
            key={type}
            size="sm"
            variant={paint.type === type ? 'default' : 'outline'}
            className="h-7 flex-1 px-1 text-xs capitalize"
            onClick={() => {
              if (type === paint.type) return;
              if (type === 'solid')
                onChange(solidPaint(paintBaseColor(paint, swatches) ?? '#4f8ff7'));
              else if (type === 'none') onChange({ type: 'none' });
              else if (type === 'gradient')
                onChange({
                  type: 'gradient',
                  gradientType: 'linear',
                  angle: 0,
                  aspectRatio: 1,
                  stops: [
                    { offset: 0, color: paintBaseColor(paint, swatches) ?? '#4f8ff7', opacity: 1 },
                    { offset: 1, color: '#ffffff', opacity: 1 },
                  ],
                });
              else
                onChange({
                  type: 'pattern',
                  motif: 'stripes',
                  foreground: paintBaseColor(paint, swatches) ?? '#1971c2',
                  background: '#ffffff',
                  scale: 16,
                  rotation: 0,
                  offsetX: 0,
                  offsetY: 0,
                });
            }}
          >
            {type}
          </Button>
        ))}
      </fieldset>
      {paint.type === 'solid' && (
        <div className="space-y-2">
          <ColorPicker
            value={paint.color}
            label="Colour"
            onChange={(color) => onChange({ ...paint, color, swatchId: undefined })}
          />
          <ColourReadout color={paintBaseColor(paint, swatches) ?? paint.color} />
          {paint.swatchId && (
            <NumberField
              label="Tint %"
              value={paint.tint ?? 100}
              min={0}
              max={100}
              onChange={(tint) => onChange({ ...paint, tint })}
            />
          )}
        </div>
      )}
      {paint.type === 'gradient' && (
        <GradientEditor paint={paint} swatches={swatches} isStroke={isStroke} onChange={onChange} />
      )}
      {paint.type === 'pattern' && <PatternEditor paint={paint} onChange={onChange} />}
    </div>
  );
}

export function ColourReadout({ color }: { color: string }) {
  const hsb = hexToHsb(color);
  const cmyk = hexToCmyk(color);
  const lab = hexToLab(color);
  const round = (v: number) => Math.round(v);
  return (
    <p className="text-caption leading-caption text-muted-foreground">
      HSB {round(hsb.h)}° {round(hsb.s)}% {round(hsb.b)}% · CMYK {round(cmyk.c)} {round(cmyk.m)}{' '}
      {round(cmyk.y)} {round(cmyk.k)} · Lab {round(lab.l)} {round(lab.a)} {round(lab.b)} · contrast
      on white {contrastRatio(color, '#ffffff').toFixed(2)}:1
    </p>
  );
}

export function StrokeEditor({
  doc,
  item,
  onChange,
}: {
  doc: VectorDocument;
  item: AppearanceItem;
  onChange: (item: AppearanceItem) => void;
}) {
  const style = item.stroke;
  if (!style) return null;
  const patch = (next: Partial<typeof style>) =>
    onChange({ ...item, stroke: { ...style, ...next } });
  const selectClass = 'h-7 rounded border bg-background px-1 text-xs';
  return (
    <div className="space-y-2 border-t pt-2">
      <div className="flex flex-wrap items-center gap-2">
        <NumberField
          label="Weight"
          value={style.weight}
          min={0.1}
          max={200}
          step={0.5}
          onChange={(weight) => patch({ weight })}
        />
        <select
          className={selectClass}
          aria-label="Stroke align"
          value={style.align}
          onChange={(event) => patch({ align: event.target.value as typeof style.align })}
        >
          <option value="center">Align centre</option>
          <option value="inside">Align inside</option>
          <option value="outside">Align outside</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClass}
          aria-label="Line cap"
          value={style.cap}
          onChange={(event) => patch({ cap: event.target.value as typeof style.cap })}
        >
          <option value="butt">Butt cap</option>
          <option value="round">Round cap</option>
          <option value="projecting">Projecting cap</option>
        </select>
        <select
          className={selectClass}
          aria-label="Line join"
          value={style.join}
          onChange={(event) => patch({ join: event.target.value as typeof style.join })}
        >
          <option value="miter">Miter join</option>
          <option value="round">Round join</option>
          <option value="bevel">Bevel join</option>
        </select>
        <NumberField
          label="Miter"
          value={style.miterLimit}
          min={1}
          max={100}
          onChange={(miterLimit) => patch({ miterLimit })}
        />
      </div>
      <label
        htmlFor="appearance-dash-pattern"
        className="flex items-center gap-1 text-xs text-muted-foreground"
      >
        Dash
        <Input
          className="h-7 flex-1 px-1 text-xs"
          id="appearance-dash-pattern"
          aria-label="Dash pattern"
          placeholder="solid — e.g. 8 4 2 4"
          value={style.dash.join(' ')}
          onChange={(event) =>
            patch({
              dash: event.target.value
                .split(/[\s,]+/)
                .filter(Boolean)
                .map(Number)
                .filter((v) => Number.isFinite(v) && v >= 0),
            })
          }
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <NumberField
          label="Dash offset"
          value={style.dashOffset}
          onChange={(dashOffset) => patch({ dashOffset })}
        />
        <select
          className={selectClass}
          aria-label="Dash alignment"
          value={style.dashAlign ?? 'none'}
          onChange={(event) => patch({ dashAlign: event.target.value as 'none' | 'corners' })}
        >
          <option value="none">Preserve exact dash lengths</option>
          <option value="corners">Align dashes to corners and ends</option>
        </select>
        {(['arrowStart', 'arrowEnd'] as const).map((key) => (
          <select
            key={key}
            className={selectClass}
            aria-label={key === 'arrowStart' ? 'Start arrowhead' : 'End arrowhead'}
            value={style[key]}
            onChange={(event) => patch({ [key]: event.target.value as typeof style.arrowStart })}
          >
            <option value="none">{key === 'arrowStart' ? 'Start: none' : 'End: none'}</option>
            <option value="triangle">Triangle</option>
            <option value="circle">Circle</option>
            <option value="diamond">Diamond</option>
            <option value="bar">Bar</option>
          </select>
        ))}
        <NumberField
          label="Arrow scale"
          value={style.arrowScale}
          min={0.1}
          max={5}
          step={0.1}
          onChange={(arrowScale) => patch({ arrowScale })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClass}
          aria-label="Width profile"
          value={style.widthProfile ?? ''}
          onChange={(event) => {
            const name = event.target.value;
            const profile =
              WIDTH_PROFILES.find((entry) => entry.name === name) ??
              doc.widthProfiles.find((entry) => entry.name === name);
            patch({
              widthProfile: name || undefined,
              widthPoints: profile?.points.length ? profile.points : undefined,
            });
          }}
        >
          <option value="">Uniform width</option>
          {[
            ...WIDTH_PROFILES.map((entry) => entry.name),
            ...doc.widthProfiles.map((e) => e.name),
          ].map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          className={selectClass}
          aria-label="Brush"
          value={item.brushId ?? ''}
          onChange={(event) => onChange({ ...item, brushId: event.target.value || undefined })}
        >
          <option value="">No brush</option>
          {doc.brushes.map((brush) => (
            <option key={brush.id} value={brush.id}>
              {brush.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
