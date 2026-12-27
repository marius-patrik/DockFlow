import { useState } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  addAppearanceItem,
  basicAppearance,
  clearAppearance,
  paintBaseColor,
  proxyPaint,
  setProxyPaint,
  updateAppearanceItem,
} from '@/lib/illustrator/appearance';
import {
  type AppearanceTargetKind,
  allGraphicStyles,
  appearanceRows,
  appearanceTarget,
  applyGraphicStyleToNodes,
  breakGraphicStyleLink,
  createGraphicStyle,
  deleteGraphicStyle,
  duplicateAppearanceRow,
  duplicateGraphicStyle,
  exportGraphicStyleLibrary,
  filterGraphicStyles,
  GRAPHIC_STYLE_LIBRARIES,
  importGraphicStyleLibrary,
  moveAppearanceRow,
  openGraphicStyleLibrary,
  redefineGraphicStyle,
  removeAppearanceRow,
  reorderAppearanceRow,
  setAppearanceTarget,
  setDefaultAppearance,
  setGraphicStyleOptions,
} from '@/lib/illustrator/appearance-stack';
import { WIDTH_PROFILES } from '@/lib/illustrator/brushes';
import {
  contrastRatio,
  type HarmonyRule,
  harmonyColors,
  hexToCmyk,
  hexToHsb,
  hexToLab,
} from '@/lib/illustrator/colour';
import {
  type Appearance,
  type AppearanceItem,
  type BlendMode,
  type GraphicStyle,
  newId,
  type Paint,
  type PatternMotif,
  type Swatch,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';

const BLEND_MODES: BlendMode[] = [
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
const HARMONY_RULES: HarmonyRule[] = [
  'complementary',
  'analogous',
  'monochromatic',
  'triad',
  'tetrad',
  'shades',
];

function PaintPreview({ paint, swatches }: { paint: Paint; swatches: Swatch[] }) {
  let background = 'transparent';
  if (paint.type === 'solid') background = paintBaseColor(paint, swatches) ?? 'transparent';
  else if (paint.type === 'gradient') {
    const stops = paint.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
    background =
      paint.gradientType === 'linear'
        ? `linear-gradient(${paint.angle + 90}deg, ${stops})`
        : `radial-gradient(circle, ${stops})`;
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

function NumberField({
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
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: label wraps the Input control
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <Input
        type="number"
        className="h-7 w-16 px-1 text-xs"
        value={Math.round(value * 100) / 100}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={(event) => {
          const next = Number.parseFloat(event.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
      />
    </label>
  );
}

function PaintEditor({
  paint,
  swatches,
  onChange,
}: {
  paint: Paint;
  swatches: Swatch[];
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
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="h-7 rounded border bg-background px-1 text-xs"
              aria-label="Gradient type"
              value={paint.gradientType}
              onChange={(event) =>
                onChange({
                  ...paint,
                  gradientType: event.target.value as 'linear' | 'radial',
                })
              }
            >
              <option value="linear">Linear</option>
              <option value="radial">Radial</option>
            </select>
            {paint.gradientType === 'linear' ? (
              <NumberField
                label="Angle"
                value={paint.angle}
                min={-360}
                max={360}
                onChange={(angle) => onChange({ ...paint, angle })}
              />
            ) : (
              <NumberField
                label="Aspect"
                value={paint.aspectRatio}
                min={0.1}
                max={4}
                step={0.1}
                onChange={(aspectRatio) => onChange({ ...paint, aspectRatio })}
              />
            )}
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                onChange({
                  ...paint,
                  stops: paint.stops.map((s) => ({ ...s, offset: 1 - s.offset })).reverse(),
                })
              }
            >
              Reverse
            </Button>
          </div>
          <div
            className="h-5 rounded border"
            style={{
              background: `linear-gradient(90deg, ${paint.stops
                .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
                .join(', ')})`,
            }}
          />
          {paint.stops.map((stop, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: stops are positional, no stable id
            <div key={index} className="flex items-center gap-1">
              <ColorPicker
                value={stop.color}
                label={`Stop ${index + 1} colour`}
                className="min-w-0 flex-1"
                inputClassName="hidden"
                onChange={(color) =>
                  onChange({
                    ...paint,
                    stops: paint.stops.map((s, i) =>
                      i === index ? { ...s, color, swatchId: undefined } : s,
                    ),
                  })
                }
              />
              <NumberField
                label="%"
                value={stop.offset * 100}
                min={0}
                max={100}
                onChange={(offset) =>
                  onChange({
                    ...paint,
                    stops: paint.stops.map((s, i) =>
                      i === index ? { ...s, offset: offset / 100 } : s,
                    ),
                  })
                }
              />
              <NumberField
                label="α%"
                value={stop.opacity * 100}
                min={0}
                max={100}
                onChange={(opacity) =>
                  onChange({
                    ...paint,
                    stops: paint.stops.map((s, i) =>
                      i === index ? { ...s, opacity: opacity / 100 } : s,
                    ),
                  })
                }
              />
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1 text-xs"
                aria-label={`Remove stop ${index + 1}`}
                disabled={paint.stops.length <= 2}
                onClick={() =>
                  onChange({ ...paint, stops: paint.stops.filter((_, i) => i !== index) })
                }
              >
                −
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() =>
              onChange({
                ...paint,
                stops: [...paint.stops, { offset: 0.5, color: '#868e96', opacity: 1 }].sort(
                  (a, b) => a.offset - b.offset,
                ),
              })
            }
          >
            Add stop
          </Button>
        </div>
      )}
      {paint.type === 'pattern' && (
        <div className="space-y-2">
          <select
            className="h-7 w-full rounded border bg-background px-1 text-xs"
            aria-label="Pattern motif"
            value={paint.motif}
            onChange={(event) => onChange({ ...paint, motif: event.target.value as PatternMotif })}
          >
            {(['stripes', 'dots', 'checker', 'crosshatch', 'grid'] as PatternMotif[]).map(
              (motif) => (
                <option key={motif} value={motif} className="capitalize">
                  {motif}
                </option>
              ),
            )}
          </select>
          <ColorPicker
            value={paint.foreground}
            label="Pattern foreground"
            onChange={(foreground) => onChange({ ...paint, foreground })}
          />
          <ColorPicker
            value={paint.background ?? '#ffffff'}
            label="Pattern background"
            onChange={(background) => onChange({ ...paint, background })}
          />
          <div className="flex flex-wrap gap-2">
            <NumberField
              label="Tile"
              value={paint.scale}
              min={2}
              max={200}
              onChange={(scale) => onChange({ ...paint, scale })}
            />
            <NumberField
              label="Rotate"
              value={paint.rotation}
              min={-360}
              max={360}
              onChange={(rotation) => onChange({ ...paint, rotation })}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function ColourReadout({ color }: { color: string }) {
  const hsb = hexToHsb(color);
  const cmyk = hexToCmyk(color);
  const lab = hexToLab(color);
  const round = (v: number) => Math.round(v);
  return (
    <p className="text-[11px] leading-4 text-muted-foreground">
      HSB {round(hsb.h)}° {round(hsb.s)}% {round(hsb.b)}% · CMYK {round(cmyk.c)} {round(cmyk.m)}{' '}
      {round(cmyk.y)} {round(cmyk.k)} · Lab {round(lab.l)} {round(lab.a)} {round(lab.b)} · contrast
      on white {contrastRatio(color, '#ffffff').toFixed(2)}:1
    </p>
  );
}

function StrokeEditor({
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
      {/* biome-ignore lint/a11y/noLabelWithoutControl: label wraps the Input control */}
      <label className="flex items-center gap-1 text-xs text-muted-foreground">
        Dash
        <Input
          className="h-7 flex-1 px-1 text-xs"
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

export function AppearanceStack({
  doc,
  node,
  onAppearance,
  onDoc,
  onEditEffect,
}: {
  doc: VectorDocument;
  node: VectorNode;
  onAppearance: (appearance: Appearance) => void;
  onDoc: (doc: VectorDocument) => void;
  onEditEffect: () => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [targetKind, setTargetKind] = useState<AppearanceTargetKind>('object');
  const [filter, setFilter] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const target =
    appearanceTarget(doc, node.id, targetKind) ?? appearanceTarget(doc, node.id, 'object');
  const appearance = target?.appearance ?? node.appearance;
  const apply = (next: Appearance) => {
    if (!target || target.kind === 'object') onAppearance(next);
    else onDoc(setAppearanceTarget(doc, target, next));
  };
  const rows = appearanceRows(appearance).filter(
    (row) => !filter || row.label.toLowerCase().includes(filter.toLowerCase()),
  );
  const linkedStyle = appearance.graphicStyleId
    ? allGraphicStyles(doc).find((style) => style.id === appearance.graphicStyleId)
    : undefined;
  const dropOnRow = (event: React.DragEvent, toIndex: number) => {
    event.preventDefault();
    if (!dragId) return;
    if (event.altKey) {
      const before = new Set(appearanceRows(appearance).map((row) => row.id));
      const duplicated = duplicateAppearanceRow(appearance, dragId);
      const copy = appearanceRows(duplicated).find((row) => !before.has(row.id));
      apply(copy ? reorderAppearanceRow(duplicated, copy.id, toIndex) : duplicated);
    } else {
      apply(reorderAppearanceRow(appearance, dragId, toIndex));
    }
    setDragId(null);
  };
  const rowKeyDown = (event: React.KeyboardEvent, rowId: string, type: string) => {
    const rowEl = event.currentTarget as HTMLElement;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      if (event.altKey && type !== 'opacity') {
        apply(moveAppearanceRow(appearance, rowId, delta as -1 | 1));
      } else {
        const siblings = [
          ...(rowEl.parentElement?.querySelectorAll<HTMLElement>('[data-appearance-row]') ?? []),
        ];
        siblings[siblings.indexOf(rowEl) + delta]?.focus();
      }
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && type !== 'opacity') {
      event.preventDefault();
      apply(removeAppearanceRow(appearance, rowId));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (type === 'effect') onEditEffect();
      else if (type === 'item') setExpandedId(expandedId === rowId ? null : rowId);
    }
  };
  return (
    <div className="space-y-2 p-2">
      <fieldset className="flex items-center gap-1" aria-label="Appearance target">
        {(['object', 'group', 'layer'] as AppearanceTargetKind[]).map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant={targetKind === kind ? 'default' : 'outline'}
            className="h-7 flex-1 px-1 text-xs capitalize"
            aria-pressed={targetKind === kind}
            disabled={kind === 'group' && !appearanceTarget(doc, node.id, 'group')}
            onClick={() => setTargetKind(kind)}
          >
            {kind}
          </Button>
        ))}
      </fieldset>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Target: {target?.label ?? node.name}
        {linkedStyle ? ` · style “${linkedStyle.name}”` : ''}
      </p>
      {linkedStyle && target?.kind === 'object' && (
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => onDoc(breakGraphicStyleLink(doc, node.id))}
        >
          Break link to style
        </Button>
      )}
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => apply(addAppearanceItem(appearance, 'fill'))}
        >
          Add fill
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => apply(addAppearanceItem(appearance, 'stroke'))}
        >
          Add stroke
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => apply(basicAppearance(appearance))}
        >
          Basic
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => apply(clearAppearance())}
        >
          Clear
        </Button>
      </div>
      <Input
        value={filter}
        placeholder="Filter appearance rows…"
        aria-label="Filter appearance rows"
        className="h-7 text-xs"
        onChange={(event) => setFilter(event.target.value)}
      />
      {appearance.items.length === 0 && (appearance.effects ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">No appearance. Add a fill or stroke.</p>
      )}
      <div className="space-y-1" role="listbox" aria-label="Appearance stack, top row paints last">
        {rows.map((row, index) => {
          if (row.type === 'opacity') {
            return (
              <div
                key={row.id}
                data-appearance-row
                tabIndex={0}
                role="option"
                aria-selected={false}
                aria-label={`${row.label}. Arrow keys move between rows.`}
                className="rounded border p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onKeyDown={(event) => rowKeyDown(event, row.id, row.type)}
              >
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  Opacity
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(appearance.opacity * 100)}
                    aria-label="Object opacity"
                    className="flex-1"
                    onChange={(event) =>
                      apply({ ...appearance, opacity: Number(event.target.value) / 100 })
                    }
                  />
                  {Math.round(appearance.opacity * 100)}%
                </label>
              </div>
            );
          }
          if (row.type === 'effect') {
            const effect = (appearance.effects ?? []).find((entry) => entry.id === row.id);
            if (!effect) return null;
            return (
              <div
                key={row.id}
                data-appearance-row
                tabIndex={0}
                role="option"
                aria-selected={false}
                aria-label={`${row.label} effect. Enter re-edits, Alt plus arrows reorder, Delete removes. Drag to reorder, Alt-drag duplicates.`}
                draggable
                onDragStart={() => setDragId(row.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => dropOnRow(event, index)}
                onKeyDown={(event) => rowKeyDown(event, row.id, row.type)}
                className="flex items-center gap-1 rounded border p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-sm"
                  aria-label={`Re-edit ${row.label}`}
                  onClick={onEditEffect}
                >
                  {row.label}
                  {effect.kind === 'warp' ? ` (${effect.style})` : ''}
                </button>
                <Tip content={effect.visible ? 'Hide effect' : 'Show effect'}>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label={effect.visible ? 'Hide effect' : 'Show effect'}
                    onClick={() =>
                      apply({
                        ...appearance,
                        effects: (appearance.effects ?? []).map((entry) =>
                          entry.id === effect.id ? { ...entry, visible: !entry.visible } : entry,
                        ),
                      })
                    }
                  >
                    {effect.visible ? '◉' : '○'}
                  </Button>
                </Tip>
                <Tip content="Duplicate effect">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Duplicate effect"
                    onClick={() => apply(duplicateAppearanceRow(appearance, row.id))}
                  >
                    ⧉
                  </Button>
                </Tip>
                <Tip content="Delete effect">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Delete effect"
                    onClick={() => apply(removeAppearanceRow(appearance, row.id))}
                  >
                    ✕
                  </Button>
                </Tip>
              </div>
            );
          }
          const item = appearance.items.find((entry) => entry.id === row.id);
          if (!item) return null;
          return (
            <div
              key={item.id}
              data-appearance-row
              tabIndex={0}
              role="option"
              aria-selected={expandedId === item.id}
              aria-label={`${row.label}. Enter expands, Alt plus arrows reorder, Delete removes. Drag to reorder, Alt-drag duplicates.`}
              draggable
              onDragStart={() => setDragId(item.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => dropOnRow(event, index)}
              onKeyDown={(event) => rowKeyDown(event, item.id, 'item')}
              className="rounded border outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center gap-1 p-1">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm capitalize"
                  aria-expanded={expandedId === item.id}
                  onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                >
                  <PaintPreview paint={item.paint} swatches={doc.swatches} />
                  <span className="truncate">
                    {item.kind}
                    {item.kind === 'stroke' && item.stroke ? ` ${item.stroke.weight}pt` : ''} ·{' '}
                    {item.paint.type}
                    {item.brushId ? ' · brush' : ''}
                  </span>
                </button>
                <Tip content={item.visible ? 'Hide item' : 'Show item'}>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label={item.visible ? 'Hide appearance item' : 'Show appearance item'}
                    onClick={() =>
                      apply(updateAppearanceItem(appearance, item.id, { visible: !item.visible }))
                    }
                  >
                    {item.visible ? '◉' : '○'}
                  </Button>
                </Tip>
                <Tip content="Move up">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Move appearance item up"
                    onClick={() => apply(moveAppearanceRow(appearance, item.id, -1))}
                  >
                    ↑
                  </Button>
                </Tip>
                <Tip content="Move down">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Move appearance item down"
                    onClick={() => apply(moveAppearanceRow(appearance, item.id, 1))}
                  >
                    ↓
                  </Button>
                </Tip>
                <Tip content="Duplicate">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Duplicate appearance item"
                    onClick={() => apply(duplicateAppearanceRow(appearance, item.id))}
                  >
                    ⧉
                  </Button>
                </Tip>
                <Tip content="Delete">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Delete appearance item"
                    onClick={() => apply(removeAppearanceRow(appearance, item.id))}
                  >
                    ×
                  </Button>
                </Tip>
              </div>
              {expandedId === item.id && (
                <div className="space-y-2 border-t p-2">
                  <PaintEditor
                    paint={item.paint}
                    swatches={doc.swatches}
                    onChange={(paint) =>
                      apply(updateAppearanceItem(appearance, item.id, { paint }))
                    }
                  />
                  <div className="flex items-center gap-2">
                    <label className="flex flex-1 items-center gap-2 text-xs text-muted-foreground">
                      Opacity
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(item.opacity * 100)}
                        aria-label="Item opacity"
                        className="flex-1"
                        onChange={(event) =>
                          apply(
                            updateAppearanceItem(appearance, item.id, {
                              opacity: Number(event.target.value) / 100,
                            }),
                          )
                        }
                      />
                      {Math.round(item.opacity * 100)}%
                    </label>
                    <select
                      className="h-7 rounded border bg-background px-1 text-xs capitalize"
                      aria-label="Blend mode"
                      value={item.blendMode}
                      onChange={(event) =>
                        apply(
                          updateAppearanceItem(appearance, item.id, {
                            blendMode: event.target.value as BlendMode,
                          }),
                        )
                      }
                    >
                      {BLEND_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </select>
                  </div>
                  {item.kind === 'stroke' && (
                    <StrokeEditor
                      doc={doc}
                      item={item}
                      onChange={(next) => apply(updateAppearanceItem(appearance, item.id, next))}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1 border-t pt-2">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => onDoc(setDefaultAppearance(doc, appearance))}
        >
          Set as default for new art
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          disabled={!doc.defaultAppearance}
          onClick={() => onDoc(setDefaultAppearance(doc, null))}
        >
          Reset default appearance
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Drag rows to restack (Alt-drag duplicates). Group/layer fills and strokes paint over the
        contained artwork.
      </p>
    </div>
  );
}

export function SwatchesPanel({
  doc,
  node,
  onDoc,
  onAppearance,
  onStatus,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onDoc: (doc: VectorDocument) => void;
  onAppearance: (appearance: Appearance) => void;
  onStatus: (status: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sortByName, setSortByName] = useState(false);
  const swatches = sortByName
    ? [...doc.swatches].sort((a, b) => a.name.localeCompare(b.name))
    : doc.swatches;
  const applySwatch = (swatch: Swatch, target: 'fill' | 'stroke') => {
    if (!node) {
      onStatus('Select artwork to apply a swatch');
      return;
    }
    const paint: Paint =
      swatch.kind === 'gradient' || swatch.kind === 'pattern'
        ? (swatch.paint ?? solidPaint(swatch.color))
        : { type: 'solid', color: swatch.color, swatchId: swatch.id, tint: 100 };
    onAppearance(setProxyPaint(node.appearance, target, paint));
  };
  return (
    <div className="space-y-2 p-2">
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => {
            const fill = node
              ? paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches)
              : null;
            const color = fill ?? '#4f8ff7';
            onDoc({
              ...doc,
              swatches: [
                ...doc.swatches,
                {
                  id: newId('swatch'),
                  name: color.toUpperCase(),
                  color,
                  kind: 'process',
                  global: true,
                },
              ],
            });
          }}
        >
          New global swatch
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          aria-pressed={sortByName}
          onClick={() => setSortByName(!sortByName)}
        >
          Sort by name
        </Button>
      </div>
      {doc.recentColors.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Recent</p>
          <div className="flex flex-wrap gap-1">
            {doc.recentColors.map((color) => (
              <Tip key={color} content={color}>
                <button
                  type="button"
                  aria-label={`Recent colour ${color}`}
                  className="size-6 rounded border"
                  style={{ background: color }}
                  onClick={() => {
                    if (node)
                      onAppearance(setProxyPaint(node.appearance, 'fill', solidPaint(color)));
                  }}
                />
              </Tip>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-5 gap-1">
        {swatches.map((swatch) => (
          <Tip
            key={swatch.id}
            content={`${swatch.name}${swatch.global ? ' (global)' : ''}${swatch.kind === 'spot' ? ' (spot)' : ''} — click fill, Alt-click stroke, double-click edit`}
          >
            <button
              type="button"
              aria-label={`Swatch ${swatch.name}`}
              className="relative aspect-square rounded border"
              style={{
                background:
                  swatch.kind === 'gradient' && swatch.paint?.type === 'gradient'
                    ? `linear-gradient(90deg, ${swatch.paint.stops.map((s) => s.color).join(', ')})`
                    : swatch.color,
              }}
              onClick={(event) => applySwatch(swatch, event.altKey ? 'stroke' : 'fill')}
              onDoubleClick={() => setEditingId(editingId === swatch.id ? null : swatch.id)}
            >
              {swatch.global && (
                <span className="absolute right-0 bottom-0 size-1.5 rounded-full bg-white ring-1 ring-black/40" />
              )}
            </button>
          </Tip>
        ))}
      </div>
      {editingId &&
        (() => {
          const swatch = doc.swatches.find((s) => s.id === editingId);
          if (!swatch) return null;
          const patch = (next: Partial<Swatch>) =>
            onDoc({
              ...doc,
              swatches: doc.swatches.map((s) => (s.id === swatch.id ? { ...s, ...next } : s)),
            });
          return (
            <div className="space-y-2 rounded border p-2">
              <Input
                value={swatch.name}
                aria-label="Swatch name"
                className="h-7 text-xs"
                onChange={(event) => patch({ name: event.target.value })}
              />
              <ColorPicker
                value={swatch.color}
                label="Swatch colour"
                onChange={(color) => patch({ color })}
              />
              <ColourReadout color={swatch.color} />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={swatch.global}
                    onChange={(event) => patch({ global: event.target.checked })}
                  />
                  Global
                </label>
                <select
                  className="h-7 rounded border bg-background px-1 text-xs"
                  aria-label="Swatch kind"
                  value={swatch.kind}
                  onChange={(event) => patch({ kind: event.target.value as Swatch['kind'] })}
                >
                  <option value="process">Process</option>
                  <option value="spot">Spot</option>
                  <option value="gradient">Gradient</option>
                  <option value="pattern">Pattern</option>
                </select>
                <Input
                  value={swatch.group ?? ''}
                  placeholder="Group"
                  aria-label="Swatch group"
                  className="h-7 w-24 text-xs"
                  onChange={(event) => patch({ group: event.target.value || undefined })}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() =>
                    onDoc({
                      ...doc,
                      swatches: [
                        ...doc.swatches,
                        { ...swatch, id: newId('swatch'), name: `${swatch.name} copy` },
                      ],
                    })
                  }
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => {
                    onDoc({ ...doc, swatches: doc.swatches.filter((s) => s.id !== swatch.id) });
                    setEditingId(null);
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          );
        })()}
      <ColourGuide doc={doc} node={node} onAppearance={onAppearance} />
    </div>
  );
}

function ColourGuide({
  doc,
  node,
  onAppearance,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onAppearance: (appearance: Appearance) => void;
}) {
  const [rule, setRule] = useState<HarmonyRule>('complementary');
  const base =
    (node && paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches)) || '#4f8ff7';
  const colors = harmonyColors(base, rule);
  return (
    <div className="space-y-1 border-t pt-2">
      <div className="flex items-center gap-2">
        <p className="text-xs font-medium">Colour Guide</p>
        <select
          className="h-7 rounded border bg-background px-1 text-xs capitalize"
          aria-label="Harmony rule"
          value={rule}
          onChange={(event) => setRule(event.target.value as HarmonyRule)}
        >
          {HARMONY_RULES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-1">
        {colors.map((color) => (
          <Tip key={color} content={color}>
            <button
              type="button"
              aria-label={`Harmony colour ${color}`}
              className="h-8 flex-1 rounded border"
              style={{ background: color }}
              onClick={() => {
                if (node) onAppearance(setProxyPaint(node.appearance, 'fill', solidPaint(color)));
              }}
            />
          </Tip>
        ))}
      </div>
    </div>
  );
}

export function GraphicStylesPanel({
  doc,
  node,
  onDoc,
  onNode,
  onStatus,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onDoc: (doc: VectorDocument) => void;
  onNode: (node: VectorNode) => void;
  onStatus: (status: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [thumbSize, setThumbSize] = useState<'small' | 'large' | 'list'>('large');
  const [libraryName, setLibraryName] = useState(GRAPHIC_STYLE_LIBRARIES[0].name);
  const [libraryJson, setLibraryJson] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const styles = filterGraphicStyles(allGraphicStyles(doc), query);
  const apply = (style: GraphicStyle, alt: boolean) => {
    if (!node) {
      onStatus('Select artwork to apply a graphic style');
      return;
    }
    const scope = style.applyScope ?? 'replace';
    const mode = alt ? (scope === 'replace' ? 'add' : 'replace') : undefined;
    onDoc(applyGraphicStyleToNodes(doc, style.id, [node.id], mode));
    onStatus(`Applied style “${style.name}” (${mode ?? scope})`);
  };
  void onNode;
  return (
    <div className="space-y-2 p-2">
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!node}
          onClick={() => {
            if (node) onDoc(createGraphicStyle(doc, node.id));
          }}
        >
          New style from selection
        </Button>
        <select
          className="h-7 rounded border bg-background px-1 text-xs"
          aria-label="Thumbnail size"
          value={thumbSize}
          onChange={(event) => setThumbSize(event.target.value as typeof thumbSize)}
        >
          <option value="small">Small thumbnails</option>
          <option value="large">Large thumbnails</option>
          <option value="list">List</option>
        </select>
      </div>
      <Input
        value={query}
        placeholder="Search graphic styles…"
        aria-label="Search graphic styles"
        className="h-7 text-xs"
        onChange={(event) => setQuery(event.target.value)}
      />
      <p className="text-[11px] text-muted-foreground">
        Click applies the style's scope, Alt-click inverts it (replace ↔ add).
      </p>
      {styles.length === 0 && (
        <p className="text-sm text-muted-foreground">No graphic styles match “{query}”.</p>
      )}
      <div className={thumbSize === 'list' ? 'space-y-1' : 'grid grid-cols-2 gap-1'}>
        {styles.map((style) => {
          const fill = style.appearance.items.find((i) => i.kind === 'fill');
          const stroke = style.appearance.items.find((i) => i.kind === 'stroke');
          const editing = editingId === style.id;
          return (
            <div key={style.id} className="rounded border p-1">
              <button
                type="button"
                className="w-full text-left"
                aria-label={`Graphic style ${style.name}${style.library ? `, library ${style.library}` : ''}`}
                onClick={(event) => apply(style, event.altKey)}
              >
                <span
                  className={`block rounded ${thumbSize === 'small' ? 'h-5' : thumbSize === 'list' ? 'h-3' : 'h-10'}`}
                  style={{
                    background: fill
                      ? fill.paint.type === 'gradient'
                        ? `linear-gradient(90deg, ${fill.paint.stops.map((s) => s.color).join(', ')})`
                        : fill.paint.type === 'pattern'
                          ? `repeating-linear-gradient(45deg, ${fill.paint.foreground} 0 4px, ${fill.paint.background ?? 'transparent'} 4px 8px)`
                          : (paintBaseColor(fill.paint, doc.swatches) ?? 'transparent')
                      : 'transparent',
                    border: stroke
                      ? `${Math.min(stroke.stroke?.weight ?? 1, 6)}px solid ${paintBaseColor(stroke.paint, doc.swatches) ?? 'transparent'}`
                      : undefined,
                    opacity: style.appearance.opacity,
                  }}
                />
                <span className="mt-1 block truncate text-xs">
                  {style.name}
                  {style.library ? ` · ${style.library}` : ''}
                  {(style.applyScope ?? 'replace') === 'add' ? ' · adds' : ''}
                </span>
              </button>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1 text-[11px]"
                  onClick={() => onDoc(duplicateGraphicStyle(doc, style.id))}
                >
                  Duplicate
                </Button>
                {!style.builtin && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1 text-[11px]"
                      aria-expanded={editing}
                      onClick={() => setEditingId(editing ? null : style.id)}
                    >
                      Options
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1 text-[11px]"
                      disabled={!node}
                      onClick={() => {
                        if (node) {
                          onDoc(redefineGraphicStyle(doc, style.id, node.id));
                          onStatus(`Redefined style “${style.name}” from selection`);
                        }
                      }}
                    >
                      Redefine
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1 text-[11px]"
                      onClick={() => onDoc(deleteGraphicStyle(doc, style.id))}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </div>
              {editing && !style.builtin && (
                <div className="space-y-1 border-t pt-1">
                  <Input
                    value={style.name}
                    aria-label="Graphic style name"
                    className="h-7 text-xs"
                    onChange={(event) =>
                      onDoc(setGraphicStyleOptions(doc, style.id, { name: event.target.value }))
                    }
                  />
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">
                    Apply
                    <select
                      className="h-7 rounded border bg-background px-1 text-xs"
                      aria-label="Graphic style apply scope"
                      value={style.applyScope ?? 'replace'}
                      onChange={(event) =>
                        onDoc(
                          setGraphicStyleOptions(doc, style.id, {
                            applyScope: event.target.value as 'replace' | 'add',
                          }),
                        )
                      }
                    >
                      <option value="replace">Replace appearance</option>
                      <option value="add">Add to appearance</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="space-y-1 border-t pt-2">
        <p className="text-xs font-medium">Style libraries</p>
        <div className="flex flex-wrap items-center gap-1">
          <select
            className="h-7 rounded border bg-background px-1 text-xs"
            aria-label="Built-in graphic style library"
            value={libraryName}
            onChange={(event) => setLibraryName(event.target.value)}
          >
            {GRAPHIC_STYLE_LIBRARIES.map((library) => (
              <option key={library.name} value={library.name}>
                {library.name} ({library.styles.length})
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => {
              onDoc(openGraphicStyleLibrary(doc, libraryName));
              onStatus(`Opened ${libraryName} style library into the document`);
            }}
          >
            Open library
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => setLibraryJson(exportGraphicStyleLibrary(doc))}
          >
            Export library JSON
          </Button>
        </div>
        <textarea
          value={libraryJson}
          aria-label="Graphic style library JSON"
          placeholder="Paste a dockflow-graphic-styles library JSON to import…"
          className="h-20 w-full rounded border bg-background p-1 text-[11px]"
          onChange={(event) => setLibraryJson(event.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!libraryJson.trim()}
          onClick={() => {
            try {
              onDoc(importGraphicStyleLibrary(doc, libraryJson));
              onStatus('Imported graphic style library');
            } catch (error) {
              onStatus(error instanceof Error ? error.message : 'Import failed');
            }
          }}
        >
          Import library
        </Button>
      </div>
    </div>
  );
}
