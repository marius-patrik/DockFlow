import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { alignShapes } from '@dockflow/plugin-slide/functions/align-shapes';
import { distributeShapes } from '@dockflow/plugin-slide/functions/distribute-shapes';
import { galleryShape } from '@dockflow/plugin-slide/functions/gallery-shape';
import { groupMemberIds } from '@dockflow/plugin-slide/functions/group-member-ids';
import { groupShapes } from '@dockflow/plugin-slide/functions/group-shapes';
import { moveShapeInZOrder } from '@dockflow/plugin-slide/functions/move-shape-in-z-order';
import { pushRecentShape } from '@dockflow/plugin-slide/functions/push-recent-shape';
import { quickStylePatch } from '@dockflow/plugin-slide/functions/quick-style-patch';
import { rotateShapes } from '@dockflow/plugin-slide/functions/rotate-shapes';
import { searchShapeGallery } from '@dockflow/plugin-slide/functions/search-shape-gallery';
import { selectionPaneRows } from '@dockflow/plugin-slide/functions/selection-pane-rows';
import { ungroupShapes } from '@dockflow/plugin-slide/functions/ungroup-shapes';
import { cloneElement, isValidElement, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EFFECT_PRESETS, QUICK_STYLES, SHAPE_CATEGORIES } from '../../functions/slide-drawing';
import type { Slide, SlideDeck, SlideShape } from '../../functions/slide-model';
import type { AlignMode, ArrangeMode } from '../../functions/slide-operations';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const btnClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const activeBtn =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs bg-accent font-medium';
const RECENT_KEY = 'dockflow-slide-recent-shapes';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const control =
    isValidElement(children) && !(children.props as { id?: string }).id
      ? cloneElement(children as ReactElement<{ id?: string }>, { id })
      : children;
  return (
    <label htmlFor={id} className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      {control}
    </label>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={(e) => onChange(e)} />
      {label}
    </label>
  );
}

export interface SlideDrawingSectionProps {
  deck: SlideDeck;
  slide: Slide;
  selected: SlideShape | null;
  selectedIds: string[];
  onShape: (id: string, patch: Partial<SlideShape>) => void;
  onShapes: (shapes: SlideShape[]) => void;
  onInsertShape: (preset: string) => void;
  onSelectShapes: (ids: string[]) => void;
  onArrange: (mode: ArrangeMode) => void;
}

/** Drawing (slice 8, §2.5): shape gallery, Quick Styles, fill / outline /
 * effects (the Shape Format pane), arrange and the selection pane. */
export function SlideDrawingSection(props: SlideDrawingSectionProps) {
  const { t } = useTranslation();
  const { deck, slide, selected, selectedIds } = props;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('basic');
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const raw = readScopedMirror(RECENT_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch (error) {
      ignoreCaughtError(
        'read recent slide shapes',
        error,
        'an unreadable recent-shapes list reads as empty',
      );
      return [];
    }
  });
  const [paneOpen, setPaneOpen] = useState(false);
  const [alignTo, setAlignTo] = useState<'slide' | 'selection'>('selection');
  const [lastUngrouped, setLastUngrouped] = useState<string[]>([]);
  const shape = (patch: Partial<SlideShape>) => {
    if (selected) props.onShape(selected.id, patch);
  };
  const ids = selectedIds.length > 0 ? selectedIds : selected ? [selected.id] : [];
  const insert = (preset: string) => {
    const next = pushRecentShape(recent, preset);
    setRecent(next);
    writeScopedMirror(RECENT_KEY, JSON.stringify(next));
    props.onInsertShape(preset);
  };
  const gallery = query
    ? searchShapeGallery(query)
    : searchShapeGallery('').filter((s) => s.category === category);
  const themeColors = [
    deck.theme.accent,
    deck.theme.text,
    deck.theme.background,
    '#16a34a',
    '#f59e0b',
    '#dc2626',
    '#9333ea',
    '#0891b2',
  ];
  const standardColors = [
    '#000000',
    '#404040',
    '#808080',
    '#c0c0c0',
    '#ffffff',
    '#c00000',
    '#ff0000',
    '#ffc000',
    '#ffff00',
    '#92d050',
    '#00b050',
    '#00b0f0',
    '#0070c0',
    '#002060',
    '#7030a0',
  ];

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.drawing', { defaultValue: 'Drawing' })}</h3>
      <Input
        className={inputClass}
        placeholder={t('slide.searchShapes', { defaultValue: 'Search shapes…' })}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search shapes"
      />
      {!query && (
        <div className="flex flex-wrap gap-1">
          {SHAPE_CATEGORIES.map((c) => (
            <Button
              variant="secondary"
              size="sm"
              key={c.id}
              type="button"
              className={category === c.id ? activeBtn : btnClass}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </Button>
          ))}
        </div>
      )}
      {recent.length > 0 && !query && (
        <>
          <span className="text-xs text-muted-foreground">Recently used</span>
          <div className="flex flex-wrap gap-1">
            {recent.map((preset) => (
              <Button
                variant="outline"
                size="sm"
                key={preset}
                type="button"
                className={btnClass}
                onClick={() => insert(preset)}
              >
                {galleryShape(preset)?.label ?? preset}
              </Button>
            ))}
          </div>
        </>
      )}
      <div className="grid max-h-44 grid-cols-3 gap-1 overflow-y-auto">
        {gallery.map((entry) => (
          <Button
            variant="plain"
            size="none"
            key={entry.preset}
            type="button"
            className="flex flex-col items-center gap-1 rounded-md border px-1 py-1.5 text-mini leading-compact"
            onClick={() => insert(entry.preset)}
          >
            <span
              aria-hidden="true"
              className="block h-5 w-8"
              style={{
                background: entry.kind === 'line' ? 'transparent' : deck.theme.accent,
                borderTop: entry.kind === 'line' ? `2px solid ${deck.theme.accent}` : undefined,
                borderRadius:
                  entry.kind === 'ellipse' ? '50%' : entry.preset.includes('round') ? 6 : undefined,
                clipPath: entry.clip,
              }}
            />
            {entry.label}
          </Button>
        ))}
        {gallery.length === 0 && <p className="text-xs text-muted-foreground">No shapes match.</p>}
      </div>

      {selected && (
        <>
          <h4 className="mt-1 font-medium">Quick Styles</h4>
          <div className="grid grid-cols-3 gap-1">
            {QUICK_STYLES.map((style) => {
              const patch = quickStylePatch(style.id, deck.theme);
              return (
                <Button
                  variant="secondary"
                  size="default"
                  key={style.id}
                  type="button"
                  aria-pressed={selected.quickStyle === style.id}
                  data-highlight-active={selected.quickStyle === style.id || undefined}
                  className={`flex flex-col items-center gap-1 rounded-md border px-1 py-1.5 text-mini leading-compact ${selected.quickStyle === style.id ? 'font-medium' : ''}`}
                  onClick={() => shape(patch)}
                >
                  <span
                    aria-hidden="true"
                    className="block h-5 w-8 rounded-sm"
                    style={{
                      background:
                        patch.fillType === 'gradient'
                          ? `linear-gradient(${patch.gradientAngle ?? 90}deg, ${patch.gradientFrom}, ${patch.gradientTo})`
                          : patch.fillType === 'none'
                            ? 'transparent'
                            : patch.fill,
                      border:
                        patch.lineColor && patch.lineColor !== 'transparent'
                          ? `2px solid ${patch.lineColor}`
                          : undefined,
                      boxShadow: patch.shapeShadow ? '3px 3px 4px rgba(0,0,0,0.4)' : undefined,
                    }}
                  />
                  {style.label}
                </Button>
              );
            })}
          </div>

          <h4 className="mt-1 font-medium">Shape Fill</h4>
          <Field label="Fill type">
            <ChoiceSelect
              className={inputClass}
              value={selected.fillType}
              onValueChange={(e) => shape({ fillType: e as SlideShape['fillType'] })}
            >
              <option value="solid">Solid fill</option>
              <option value="gradient">Gradient fill</option>
              <option value="picture">Picture fill</option>
              <option value="texture">Texture fill</option>
              <option value="none">No fill</option>
            </ChoiceSelect>
          </Field>
          {(selected.fillType === 'solid' || selected.fillType === 'texture') && (
            <>
              <span className="text-xs text-muted-foreground">Theme colours</span>
              <div className="flex flex-wrap gap-1">
                {themeColors.map((c) => (
                  <Button
                    variant="plain"
                    size="none"
                    key={c}
                    type="button"
                    aria-label={`Fill ${c}`}
                    className="h-5 w-5 rounded border"
                    style={{ background: c }}
                    onClick={() => shape({ fill: c })}
                  />
                ))}
              </div>
              <span className="text-xs text-muted-foreground">Standard colours</span>
              <div className="flex flex-wrap gap-1">
                {standardColors.map((c) => (
                  <Button
                    variant="plain"
                    size="none"
                    key={c}
                    type="button"
                    aria-label={`Fill ${c}`}
                    className="h-5 w-5 rounded border"
                    style={{ background: c }}
                    onClick={() => shape({ fill: c })}
                  />
                ))}
              </div>
              <Field label="Custom colour">
                <ColorPicker
                  value={selected.fill === 'transparent' ? '#2563eb' : selected.fill}
                  onChange={(c) => shape({ fill: c })}
                />
              </Field>
            </>
          )}
          {selected.fillType === 'gradient' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Gradient from">
                  <ColorPicker
                    value={selected.gradientFrom}
                    onChange={(c) => shape({ gradientFrom: c })}
                  />
                </Field>
                <Field label="Gradient to">
                  <ColorPicker
                    value={selected.gradientTo}
                    onChange={(c) => shape({ gradientTo: c })}
                  />
                </Field>
              </div>
              <Field label={`Gradient angle (${selected.gradientAngle}°)`}>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={selected.gradientAngle}
                  onChange={(e) => shape({ gradientAngle: Number(e.target.value) })}
                  aria-label="Gradient angle"
                />
              </Field>
            </>
          )}
          {selected.fillType === 'picture' && (
            <label className="flex cursor-pointer items-center gap-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm">
              Choose picture…
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => shape({ fillImageDataUrl: String(reader.result) });
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          )}
          {selected.fillType === 'texture' && (
            <Field label="Texture">
              <ChoiceSelect
                className={inputClass}
                value={selected.texture}
                onValueChange={(e) => shape({ texture: e as SlideShape['texture'] })}
              >
                {['dots', 'diagonal', 'grid', 'cross', 'waves'].map((texture) => (
                  <option key={texture} value={texture}>
                    {texture}
                  </option>
                ))}
              </ChoiceSelect>
            </Field>
          )}

          <h4 className="mt-1 font-medium">Shape Outline</h4>
          <Field label="Outline colour">
            <ColorPicker
              value={selected.lineColor === 'transparent' ? '#111111' : selected.lineColor}
              onChange={(c) => shape({ lineColor: c })}
            />
          </Field>
          <div className="flex flex-wrap gap-1">
            {[0.5, 1, 1.5, 2.25, 3, 4.5, 6].map((w) => (
              <Button
                variant="secondary"
                size="sm"
                key={w}
                type="button"
                className={selected.lineWidth === w ? activeBtn : btnClass}
                onClick={() => shape({ lineWidth: w })}
              >
                {w} pt
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => shape({ lineColor: 'transparent' })}
            >
              No outline
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Dashes">
              <ChoiceSelect
                className={inputClass}
                value={selected.dash}
                onValueChange={(e) => shape({ dash: e as SlideShape['dash'] })}
              >
                <option value="solid">Solid</option>
                <option value="dash">Dash</option>
                <option value="dot">Dot</option>
                <option value="dashDot">Dash-dot</option>
                <option value="longDash">Long dash</option>
                <option value="roundDot">Round dot</option>
              </ChoiceSelect>
            </Field>
            <Field label="Cap">
              <ChoiceSelect
                className={inputClass}
                value={selected.lineCap}
                onValueChange={(e) => shape({ lineCap: e as SlideShape['lineCap'] })}
              >
                <option value="flat">Flat</option>
                <option value="round">Round</option>
                <option value="square">Square</option>
              </ChoiceSelect>
            </Field>
            <Field label="Join">
              <ChoiceSelect
                className={inputClass}
                value={selected.lineJoin}
                onValueChange={(e) => shape({ lineJoin: e as SlideShape['lineJoin'] })}
              >
                <option value="miter">Miter</option>
                <option value="round">Round</option>
                <option value="bevel">Bevel</option>
              </ChoiceSelect>
            </Field>
            <Field label="Arrow start">
              <ChoiceSelect
                className={inputClass}
                value={selected.arrowStart}
                onValueChange={(e) => shape({ arrowStart: e as SlideShape['arrowStart'] })}
              >
                {['none', 'arrow', 'stealth', 'diamond', 'oval', 'triangle'].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </ChoiceSelect>
            </Field>
            <Field label="Arrow end">
              <ChoiceSelect
                className={inputClass}
                value={selected.arrowEnd}
                onValueChange={(e) => shape({ arrowEnd: e as SlideShape['arrowEnd'] })}
              >
                {['none', 'arrow', 'stealth', 'diamond', 'oval', 'triangle'].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </ChoiceSelect>
            </Field>
          </div>

          <h4 className="mt-1 font-medium">Shape Effects</h4>
          <Field label="Preset">
            <ChoiceSelect
              className={inputClass}
              value={selected.effectPreset}
              onValueChange={(e) => {
                const preset = EFFECT_PRESETS.find((p) => p.id === e);
                shape({ effectPreset: e, ...(preset?.patch ?? {}) });
              }}
            >
              {EFFECT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </ChoiceSelect>
          </Field>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            <Check
              label="Shadow"
              checked={selected.shapeShadow}
              onChange={(v) => shape({ shapeShadow: v })}
            />
            <Check
              label="Reflection"
              checked={selected.shapeReflection}
              onChange={(v) => shape({ shapeReflection: v })}
            />
            <Check
              label="Glow"
              checked={selected.shapeGlow}
              onChange={(v) => shape({ shapeGlow: v })}
            />
            <Check
              label="Soft edges"
              checked={selected.shapeSoftEdges}
              onChange={(v) => shape({ shapeSoftEdges: v })}
            />
            <Check
              label="Bevel"
              checked={selected.shapeBevel}
              onChange={(v) => shape({ shapeBevel: v })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label={`3-D rotation X (${selected.shapeRotation3d}°)`}>
              <input
                type="range"
                min={-60}
                max={60}
                step={2}
                value={selected.shapeRotation3d}
                onChange={(e) => shape({ shapeRotation3d: Number(e.target.value) })}
                aria-label="3-D rotation X"
              />
            </Field>
            <Field label={`3-D rotation Y (${selected.shapeRotation3dY}°)`}>
              <input
                type="range"
                min={-60}
                max={60}
                step={2}
                value={selected.shapeRotation3dY}
                onChange={(e) => shape({ shapeRotation3dY: Number(e.target.value) })}
                aria-label="3-D rotation Y"
              />
            </Field>
          </div>

          <h4 className="mt-1 font-medium">Arrange</h4>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ['front', 'Bring to front'],
                ['forward', 'Bring forward'],
                ['backward', 'Send backward'],
                ['back', 'Send to back'],
              ] as Array<[ArrangeMode, string]>
            ).map(([mode, label]) => (
              <Button
                variant="outline"
                size="sm"
                key={mode}
                type="button"
                className={btnClass}
                onClick={() => props.onArrange(mode)}
              >
                {label}
              </Button>
            ))}
          </div>
          <Field label="Align relative to">
            <ChoiceSelect
              className={inputClass}
              value={alignTo}
              onValueChange={(e) => setAlignTo(e as 'slide' | 'selection')}
            >
              <option value="selection">Selection</option>
              <option value="slide">Slide</option>
            </ChoiceSelect>
          </Field>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['left', 'Align left'],
                ['center', 'Align centre'],
                ['right', 'Align right'],
                ['top', 'Align top'],
                ['middle', 'Align middle'],
                ['bottom', 'Align bottom'],
              ] as Array<[AlignMode, string]>
            ).map(([mode, label]) => (
              <Button
                variant="outline"
                size="sm"
                key={mode}
                type="button"
                className={btnClass}
                onClick={() => props.onShapes(alignShapes(slide.shapes, ids, mode, alignTo, deck))}
              >
                {label}
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              disabled={ids.length < 3}
              onClick={() => props.onShapes(distributeShapes(slide.shapes, ids, 'horizontal'))}
            >
              Distribute horizontally
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              disabled={ids.length < 3}
              onClick={() => props.onShapes(distributeShapes(slide.shapes, ids, 'vertical'))}
            >
              Distribute vertically
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => props.onShapes(rotateShapes(slide.shapes, ids, 'right90'))}
            >
              Rotate right 90°
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => props.onShapes(rotateShapes(slide.shapes, ids, 'left90'))}
            >
              Rotate left 90°
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => props.onShapes(rotateShapes(slide.shapes, ids, 'flipH'))}
            >
              Flip horizontal
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => props.onShapes(rotateShapes(slide.shapes, ids, 'flipV'))}
            >
              Flip vertical
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              disabled={ids.length < 2}
              onClick={() => props.onShapes(groupShapes(slide.shapes, ids).shapes)}
            >
              Group
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              disabled={!selected.groupId}
              onClick={() => {
                setLastUngrouped(groupMemberIds(slide.shapes, selected.id));
                props.onShapes(ungroupShapes(slide.shapes, ids));
              }}
            >
              Ungroup
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              disabled={lastUngrouped.length < 2}
              onClick={() => props.onShapes(groupShapes(slide.shapes, lastUngrouped).shapes)}
            >
              Regroup
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Shift-click shapes on the canvas to select several. Drag the round handle above a
            selected shape to rotate freely; exact angle is in the shape fields.
          </p>
        </>
      )}

      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnClass}
        aria-expanded={paneOpen}
        onClick={() => setPaneOpen(!paneOpen)}
      >
        {t('slide.selectionPane', { defaultValue: 'Selection Pane' })} {paneOpen ? '▾' : '▸'}
      </Button>
      {paneOpen && (
        <ul className="flex flex-col gap-1">
          {selectionPaneRows(slide.shapes).map((row) => (
            <li key={row.id} className="flex items-center gap-1 text-xs">
              <Checkbox
                aria-label={`Select ${row.name}`}
                checked={ids.includes(row.id)}
                onCheckedChange={(e) =>
                  props.onSelectShapes(e ? [...ids, row.id] : ids.filter((id) => id !== row.id))
                }
              />
              <Button
                variant="secondary"
                size="default"
                type="button"
                aria-current={selected?.id === row.id || undefined}
                data-highlight-active={selected?.id === row.id || undefined}
                className={`flex-1 truncate rounded border px-2 py-1 text-start ${selected?.id === row.id ? 'font-medium' : ''}`}
                onClick={() => props.onSelectShapes(groupMemberIds(slide.shapes, row.id))}
              >
                {row.name}
                {row.groupId ? ' (group)' : ''}
                {row.hidden ? ' — hidden' : ''}
                {row.locked ? ' — locked' : ''}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnClass}
                aria-label={`Show or hide ${row.name}`}
                onClick={() => props.onShape(row.id, { hidden: !row.hidden })}
              >
                {row.hidden ? 'Show' : 'Hide'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnClass}
                aria-label={`Move ${row.name} up`}
                onClick={() => props.onShapes(moveShapeInZOrder(slide.shapes, row.id, 'up'))}
              >
                ↑
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnClass}
                aria-label={`Move ${row.name} down`}
                onClick={() => props.onShapes(moveShapeInZOrder(slide.shapes, row.id, 'down'))}
              >
                ↓
              </Button>
            </li>
          ))}
          {slide.shapes.length === 0 && (
            <li className="text-xs text-muted-foreground">No shapes on this slide.</li>
          )}
        </ul>
      )}
    </section>
  );
}
