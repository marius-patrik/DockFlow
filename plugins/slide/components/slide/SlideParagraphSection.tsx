import { List, Workflow } from '@dockflow/lib/components/AnimatedIcon';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { detectShellKind } from '@dockflow/lib/detect-shell-kind';
import { cloneElement, isValidElement, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SMARTART_LAYOUTS } from '../../functions/slide-illustrations';
import type { SlideShape } from '../../functions/slide-model';
import {
  BULLET_GALLERY,
  canConvertToSmartArt,
  convertParagraphsToSmartArt,
  convertSmartArtToParagraphs,
  LINE_SPACING_PRESETS,
  NUMBER_STYLES,
  paragraphLines,
  rulerTicks,
  type SmartArtGrouping,
  shiftListLevels,
  smartArtConversionPreview,
  suggestSmartArtLayout,
  toggleListType,
} from '../../functions/slide-paragraph';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const btnClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const activeBtn =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs bg-accent font-medium';
/**
 * Stable React keys for editable rows whose model items carry no id and
 * are edited by position (a content key would remount the focused input
 * mid-edit). Ids belong to row slots of one owner list: they survive
 * value edits and appends, and regenerate when the owner changes.
 */
function usePositionalRowIds(ownerId: string | null, count: number): string[] {
  const [state, setState] = useState<{ ownerId: string | null; ids: string[] }>({
    ownerId,
    ids: [],
  });
  if (state.ownerId !== ownerId || state.ids.length !== count) {
    const ids = state.ownerId === ownerId ? state.ids.slice(0, count) : [];
    while (ids.length < count) ids.push(crypto.randomUUID());
    setState({ ownerId, ids });
    return ids;
  }
  return state.ids;
}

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

function Num({
  label,
  value,
  step = 0.05,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <Field label={label}>
      <NumericInput
        id={id}
        aria-label={label}
        value={Math.round(value * 100) / 100}
        step={step}
        min={min}
        max={max}
        unit={unit}
        onChange={onChange}
      />
    </Field>
  );
}

/** Ruler over the selected shape: inch ticks, indent markers, tab stops
 * (click adds a stop, click a stop removes it). */
function Ruler({
  selected,
  onShape,
}: {
  selected: SlideShape;
  onShape: (patch: Partial<SlideShape>) => void;
}) {
  const width = Math.max(1, selected.w);
  const pct = (posIn: number) => `${(posIn / width) * 100}%`;
  const tabStopIds = usePositionalRowIds(selected.id, selected.tabStops.length);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">Ruler (in) — click adds a tab stop</span>
      <Button
        variant="secondary"
        size="sm"
        type="button"
        aria-label="Ruler: click to add tab stop"
        className="relative h-7 w-full rounded-sm border bg-muted/40"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const posIn = Math.round(((e.clientX - rect.left) / rect.width) * width * 8) / 8;
          if (posIn <= 0) return;
          onShape({
            tabStops: [
              ...selected.tabStops,
              { posIn, align: 'left' as const, leader: 'none' as const },
            ]
              .sort((a, b) => a.posIn - b.posIn)
              .slice(0, 32),
          });
        }}
      >
        {rulerTicks(width).map((tick) => (
          <span
            key={tick.posIn}
            className="absolute bottom-0 w-px bg-muted-foreground/60"
            style={{ left: pct(tick.posIn), height: tick.major ? 10 : 5 }}
          >
            {tick.label && (
              <span className="absolute -top-3.5 left-0.5 text-micro text-muted-foreground">
                {tick.label}
              </span>
            )}
          </span>
        ))}
        <Tip content="Left indent">
          <span
            className="absolute top-0 text-micro"
            style={{ left: pct(selected.marginLeftIn + selected.indentLeftIn) }}
          >
            ▽
          </span>
        </Tip>
        <Tip content="First line indent">
          <span
            className="absolute top-0 text-micro"
            style={{ left: pct(selected.marginLeftIn + selected.indentFirstLineIn) }}
          >
            △
          </span>
        </Tip>
        {selected.tabStops.map((stop) => (
          <Tip
            key={`${stop.posIn}-${stop.align}`}
            content={`Tab stop ${stop.posIn}in (${stop.align})`}
          >
            <span className="absolute top-0 text-mini font-bold" style={{ left: pct(stop.posIn) }}>
              {stop.align === 'center' ? '⊥' : stop.align === 'right' ? '┘' : 'L'}
            </span>
          </Tip>
        ))}
      </Button>
      {selected.tabStops.length > 0 && (
        <div className="flex flex-col gap-1">
          {selected.tabStops.map((stop, i) => (
            <div key={tabStopIds[i]} className="flex items-center gap-1">
              <span className="w-14 text-xs">{stop.posIn} in</span>
              <ChoiceSelect
                aria-label="Tab stop alignment"
                className={inputClass}
                value={stop.align}
                onValueChange={(e) =>
                  onShape({
                    tabStops: selected.tabStops.map((s, j) =>
                      j === i ? { ...s, align: e as typeof s.align } : s,
                    ),
                  })
                }
              >
                <option value="left">Left</option>
                <option value="center">Centre</option>
                <option value="right">Right</option>
                <option value="decimal">Decimal</option>
              </ChoiceSelect>
              <ChoiceSelect
                aria-label="Tab leader"
                className={inputClass}
                value={stop.leader}
                onValueChange={(e) =>
                  onShape({
                    tabStops: selected.tabStops.map((s, j) =>
                      j === i ? { ...s, leader: e as typeof s.leader } : s,
                    ),
                  })
                }
              >
                <option value="none">No leader</option>
                <option value="dot">……</option>
                <option value="dash">------</option>
                <option value="underscore">______</option>
              </ChoiceSelect>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnClass}
                aria-label={`Remove tab stop ${stop.posIn}in`}
                onClick={() => onShape({ tabStops: selected.tabStops.filter((_, j) => j !== i) })}
              >
                ✕
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Convert to SmartArt (§2.4): layout/grouping/node-cap controls with
 * live preview; convert back to text on a SmartArt graphic. */
function SmartArtConvertBlock({
  selected,
  onShape,
}: {
  selected: SlideShape;
  onShape: (patch: Partial<SlideShape>) => void;
}) {
  const { t } = useTranslation();
  const [smartArtLayoutChoice, setSmartArtLayoutChoice] = useState<string | null>(null);
  const [smartArtGrouping, setSmartArtGrouping] = useState<SmartArtGrouping>('grouped');
  const [smartArtMaxNodes, setSmartArtMaxNodes] = useState(12);
  const [smartArtShapeId, setSmartArtShapeId] = useState(selected.id);
  if (smartArtShapeId !== selected.id) {
    setSmartArtShapeId(selected.id);
    setSmartArtLayoutChoice(null);
  }
  const smartArtOptions = {
    layoutId: smartArtLayoutChoice ?? suggestSmartArtLayout(selected),
    grouping: smartArtGrouping,
    maxItems: smartArtMaxNodes,
  };
  const smartArtPreview = smartArtConversionPreview(selected, smartArtOptions);
  const smartArtCategories = [...new Set(SMARTART_LAYOUTS.map((layout) => layout.category))];
  const smartArtLayoutSelect = (value: string, onChange: (layoutId: string) => void) => (
    <Field label={t('slide.smartArtLayout', 'SmartArt layout')}>
      <ChoiceSelect
        className={inputClass}
        value={value}
        onValueChange={(e) => onChange(e)}
        aria-label={t('slide.smartArtLayout', 'SmartArt layout')}
      >
        {smartArtCategories.map((category) => (
          <optgroup
            key={category}
            label={t(
              `slide.smartArtCategory${category.charAt(0).toUpperCase()}${category.slice(1)}`,
              category,
            )}
          >
            {SMARTART_LAYOUTS.filter((layout) => layout.category === category).map((layout) => (
              <option key={layout.id} value={layout.id}>
                {layout.title}
              </option>
            ))}
          </optgroup>
        ))}
      </ChoiceSelect>
    </Field>
  );
  return (
    <>
      {selected.kind === 'smartart' ? (
        <div className="flex flex-col gap-2">
          {smartArtLayoutSelect(selected.smartArtLayout || 'basic-list', (layoutId) =>
            onShape({ smartArtLayout: layoutId }),
          )}
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={`${btnClass} inline-flex items-center gap-1`}
            onClick={() => {
              const patch = convertSmartArtToParagraphs(selected);
              if (patch) onShape(patch);
            }}
          >
            <List className="size-(--icon-size-sm)" />
            {t('slide.convertSmartArtToText', 'Convert back to text')}
          </Button>
        </div>
      ) : canConvertToSmartArt(selected) && smartArtPreview ? (
        <div className="flex flex-col gap-2">
          {smartArtLayoutSelect(smartArtOptions.layoutId, setSmartArtLayoutChoice)}
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('slide.smartArtGrouping', 'Paragraph grouping')}>
              <ChoiceSelect
                className={inputClass}
                value={smartArtGrouping}
                onValueChange={(e) => setSmartArtGrouping(e as SmartArtGrouping)}
                aria-label={t('slide.smartArtGrouping', 'Paragraph grouping')}
              >
                <option value="grouped">
                  {t('slide.smartArtGroupingGrouped', 'Sub-levels inside node')}
                </option>
                <option value="flat">
                  {t('slide.smartArtGroupingFlat', 'Every paragraph a node')}
                </option>
                <option value="topOnly">
                  {t('slide.smartArtGroupingTopOnly', 'Top level only')}
                </option>
              </ChoiceSelect>
            </Field>
            <Num
              label={t('slide.smartArtMaxNodes', 'Max nodes')}
              step={1}
              min={1}
              max={12}
              value={smartArtMaxNodes}
              onChange={(v) => setSmartArtMaxNodes(Math.round(v))}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t('slide.smartArtConvertPreview', {
              defaultValue: '{{nodes}} node(s) from {{lines}} paragraph(s)',
              nodes: smartArtPreview.items.length,
              lines: smartArtPreview.sourceLines,
            })}
            {smartArtPreview.overflowMerged > 0 &&
              ` · ${t('slide.smartArtConvertOverflow', {
                defaultValue: '{{count}} extra paragraph(s) merge into the last node',
                count: smartArtPreview.overflowMerged,
              })}`}
            {smartArtPreview.skippedLines > 0 &&
              ` · ${t('slide.smartArtConvertSkipped', {
                defaultValue: '{{count}} sub-level paragraph(s) skipped',
                count: smartArtPreview.skippedLines,
              })}`}
          </p>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={`${btnClass} inline-flex items-center gap-1`}
            onClick={() => {
              const patch = convertParagraphsToSmartArt(selected, smartArtOptions);
              if (patch) onShape(patch);
            }}
          >
            <Workflow className="size-(--icon-size-sm)" />
            {t('slide.convertToSmartArt', 'Convert to SmartArt')}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t(
            'slide.smartArtConvertHint',
            'Select a text shape with paragraphs to convert it to SmartArt.',
          )}
        </p>
      )}
    </>
  );
}

/** Home §2.4 Paragraph section (slice 7): bullets, numbering, multilevel
 * levels, line spacing, alignment, direction, columns, Paragraph dialog,
 * ruler with tab stops, AutoFit, wrap, margins, RTL. */
export function SlideParagraphSection({
  selected,
  onShape,
}: {
  selected: SlideShape;
  onShape: (patch: Partial<SlideShape>) => void;
}) {
  const { t } = useTranslation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const allLines = selected.text.split('\n').map((_, i) => i);
  const markers = paragraphLines(selected)
    .map((l) => l.marker)
    .filter(Boolean)
    .slice(0, 6)
    .join(' ');

  const dialogControls = (
    <>
      <div className="grid grid-cols-3 gap-2">
        <Num
          label="Indent left (in)"
          value={selected.indentLeftIn}
          onChange={(v) => onShape({ indentLeftIn: v })}
        />
        <Num
          label="Indent right (in)"
          value={selected.indentRightIn}
          onChange={(v) => onShape({ indentRightIn: v })}
        />
        <Num
          label="First line (in)"
          value={selected.indentFirstLineIn}
          onChange={(v) => onShape({ indentFirstLineIn: v })}
        />
        <Num
          label="Space before (pt)"
          step={1}
          min={0}
          value={selected.spaceBeforePt}
          onChange={(v) => onShape({ spaceBeforePt: v })}
        />
        <Num
          label="Space after (pt)"
          step={1}
          min={0}
          value={selected.spaceAfterPt}
          onChange={(v) => onShape({ spaceAfterPt: v })}
        />
        <Num
          label="Columns"
          step={1}
          min={1}
          max={8}
          value={selected.columns}
          onChange={(v) => onShape({ columns: Math.round(v) })}
        />
        <Num
          label="Column spacing (in)"
          min={0}
          value={selected.columnSpacingIn}
          onChange={(v) => onShape({ columnSpacingIn: v })}
        />
      </div>
      <div className="grid grid-cols-4 gap-2">
        <Num
          label="Margin L (in)"
          min={0}
          value={selected.marginLeftIn}
          onChange={(v) => onShape({ marginLeftIn: v })}
        />
        <Num
          label="Margin R (in)"
          min={0}
          value={selected.marginRightIn}
          onChange={(v) => onShape({ marginRightIn: v })}
        />
        <Num
          label="Margin T (in)"
          min={0}
          value={selected.marginTopIn}
          onChange={(v) => onShape({ marginTopIn: v })}
        />
        <Num
          label="Margin B (in)"
          min={0}
          value={selected.marginBottomIn}
          onChange={(v) => onShape({ marginBottomIn: v })}
        />
      </div>
      <Field label="AutoFit">
        <ChoiceSelect
          className={inputClass}
          value={selected.autoFit}
          onValueChange={(e) => onShape({ autoFit: e as SlideShape['autoFit'] })}
        >
          <option value="none">Do not autofit</option>
          <option value="shrink">Shrink text on overflow</option>
          <option value="resize">Resize shape to fit text</option>
        </ChoiceSelect>
      </Field>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <Check
          label="Word wrap"
          checked={selected.wordWrap}
          onChange={(v) => onShape({ wordWrap: v })}
        />
        <Check label="Right-to-left" checked={selected.rtl} onChange={(v) => onShape({ rtl: v })} />
        <Check
          label="Keep lines together"
          checked={selected.keepLinesTogether}
          onChange={(v) => onShape({ keepLinesTogether: v })}
        />
        <Check
          label="Keep with next"
          checked={selected.keepWithNext}
          onChange={(v) => onShape({ keepWithNext: v })}
        />
        <Check
          label="Widow control"
          checked={selected.widowControl}
          onChange={(v) => onShape({ widowControl: v })}
        />
      </div>
      <Ruler selected={selected} onShape={onShape} />
    </>
  );

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h4 className="font-medium">{t('slide.paragraph', 'Paragraph')}</h4>
      <SmartArtConvertBlock selected={selected} onShape={onShape} />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className={selected.listType === 'bullet' ? activeBtn : btnClass}
          aria-pressed={selected.listType === 'bullet'}
          onClick={() => onShape(toggleListType(selected, 'bullet'))}
        >
          {t('slide.bullets', 'Bullets')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className={selected.listType === 'number' ? activeBtn : btnClass}
          aria-pressed={selected.listType === 'number'}
          onClick={() => onShape(toggleListType(selected, 'number'))}
        >
          {t('slide.numbering', 'Numbering')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnClass}
          aria-label="Level: decrease list level"
          onClick={() => onShape({ listLevels: shiftListLevels(selected, allLines, -1) })}
        >
          ⇤ Level
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnClass}
          aria-label="Level: increase list level"
          onClick={() => onShape({ listLevels: shiftListLevels(selected, allLines, 1) })}
        >
          Level ⇥
        </Button>
      </div>
      {markers && <p className="text-xs text-muted-foreground">Markers: {markers}</p>}
      {selected.listType === 'bullet' && (
        <>
          <fieldset className="flex flex-wrap gap-1" aria-label="Bullet gallery">
            {BULLET_GALLERY.map((bullet) => (
              <Button
                variant="secondary"
                size="sm"
                key={bullet.id}
                type="button"
                className={selected.bulletChar === bullet.char ? activeBtn : btnClass}
                aria-label={bullet.label}
                onClick={() => onShape({ bulletChar: bullet.char, bulletImageDataUrl: undefined })}
              >
                {bullet.char}
              </Button>
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Custom bullet character">
              <Input
                className={inputClass}
                maxLength={8}
                value={selected.bulletChar}
                onChange={(e) => onShape({ bulletChar: e.target.value || '•' })}
              />
            </Field>
            <Num
              label="Bullet size (%)"
              step={5}
              min={25}
              max={400}
              value={selected.bulletSizePct}
              onChange={(v) => onShape({ bulletSizePct: v })}
            />
            <Num
              label="Bullet indent (in)"
              min={0}
              value={selected.bulletIndentIn}
              onChange={(v) => onShape({ bulletIndentIn: v })}
            />
          </div>
          <Field label="Bullet colour (empty = text colour)">
            <div className="flex items-center gap-2">
              <ColorPicker
                value={selected.bulletColor || selected.color}
                onChange={(c) => onShape({ bulletColor: c })}
              />
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnClass}
                onClick={() => onShape({ bulletColor: '' })}
              >
                Follow text
              </Button>
            </div>
          </Field>
          <Field label="Picture bullet">
            <input
              type="file"
              accept="image/*"
              className="text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => onShape({ bulletImageDataUrl: String(reader.result) });
                reader.readAsDataURL(file);
              }}
            />
          </Field>
          {selected.bulletImageDataUrl && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => onShape({ bulletImageDataUrl: undefined })}
            >
              Remove picture bullet
            </Button>
          )}
        </>
      )}
      {selected.listType === 'number' && (
        <>
          <Field label="Numbering style">
            <ChoiceSelect
              className={inputClass}
              value={selected.numberStyle}
              onValueChange={(e) => onShape({ numberStyle: e as SlideShape['numberStyle'] })}
            >
              {NUMBER_STYLES.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.label}
                </option>
              ))}
            </ChoiceSelect>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Num
              label="Start at"
              step={1}
              min={0}
              value={selected.numberStart}
              onChange={(v) => onShape({ numberStart: Math.round(v) })}
            />
            <Field label="Custom format (%1 = number)">
              <Input
                className={inputClass}
                placeholder="§%1."
                aria-label="§%1"
                value={selected.numberFormat}
                onChange={(e) => onShape({ numberFormat: e.target.value })}
              />
            </Field>
          </div>
        </>
      )}
      <fieldset className="flex flex-wrap gap-1" aria-label="Paragraph alignment">
        {(
          [
            // Shell-aware align shortcut labels (TODO 55).
            ['left', `Left (${detectShellKind() === 'native' ? 'Ctrl+L' : 'Ctrl+Alt+Shift+L'})`],
            [
              'center',
              `Centre (${detectShellKind() === 'native' ? 'Ctrl+E' : 'Ctrl+Alt+Shift+E'})`,
            ],
            ['right', `Right (${detectShellKind() === 'native' ? 'Ctrl+R' : 'Ctrl+Alt+Shift+R'})`],
            [
              'justify',
              `Justify (${detectShellKind() === 'native' ? 'Ctrl+J' : 'Ctrl+Alt+Shift+J'})`,
            ],
            ['distributed', 'Distributed'],
          ] as [SlideShape['align'], string][]
        ).map(([align, label]) => (
          <Button
            variant="secondary"
            size="sm"
            key={align}
            type="button"
            className={selected.align === align ? activeBtn : btnClass}
            aria-pressed={selected.align === align}
            onClick={() => onShape({ align })}
          >
            {label}
          </Button>
        ))}
      </fieldset>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Line spacing">
          <ChoiceSelect
            className={inputClass}
            value={
              selected.lineSpacingMode !== 'multiple'
                ? selected.lineSpacingMode
                : (LINE_SPACING_PRESETS.find((p) => p.multiple === selected.lineHeight)?.id ??
                  'multiple')
            }
            onValueChange={(e) => {
              const preset = LINE_SPACING_PRESETS.find((p) => p.id === e);
              if (preset) onShape({ lineSpacingMode: 'multiple', lineHeight: preset.multiple });
              else if (e === 'exact' || e === 'atLeast') onShape({ lineSpacingMode: e });
              else onShape({ lineSpacingMode: 'multiple' });
            }}
          >
            {LINE_SPACING_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            <option value="multiple">Multiple</option>
            <option value="exact">Exact</option>
            <option value="atLeast">At least</option>
          </ChoiceSelect>
        </Field>
        {selected.lineSpacingMode === 'multiple' ? (
          <Num
            label="Multiple"
            step={0.05}
            min={0.5}
            max={4}
            value={selected.lineHeight}
            onChange={(v) => onShape({ lineHeight: v })}
          />
        ) : (
          <Num
            label="Spacing (pt)"
            step={1}
            min={1}
            value={selected.lineSpacingPt}
            onChange={(v) => onShape({ lineSpacingPt: v })}
          />
        )}
        <Field label="Text direction">
          <ChoiceSelect
            className={inputClass}
            value={selected.textDirection}
            onValueChange={(e) => onShape({ textDirection: e as SlideShape['textDirection'] })}
          >
            <option value="horizontal">Horizontal</option>
            <option value="rotate90">Rotate 90°</option>
            <option value="rotate270">Rotate 270°</option>
            <option value="stacked">Stacked</option>
          </ChoiceSelect>
        </Field>
        <Field label="Align text in shape">
          <ChoiceSelect
            className={inputClass}
            value={selected.valign}
            onValueChange={(e) => onShape({ valign: e as SlideShape['valign'] })}
          >
            <option value="top">Top</option>
            <option value="middle">Middle</option>
            <option value="bottom">Bottom</option>
          </ChoiceSelect>
        </Field>
      </div>
      {dialogControls}
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnClass}
        onClick={() => setDialogOpen(true)}
      >
        {t('slide.paragraphDialog', 'Paragraph dialog…')}
      </Button>
      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Paragraph"
        >
          <div className="flex max-h-[85vh] w-[min(36rem,92vw)] flex-col gap-3 overflow-y-auto rounded-lg border bg-background p-4">
            <h3 className="font-medium">Paragraph</h3>
            <p className="text-sm text-muted-foreground">
              Alignment {selected.align} · {selected.listType} list · spacing{' '}
              {selected.lineSpacingMode}
            </p>
            {dialogControls}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnClass}
              onClick={() => setDialogOpen(false)}
            >
              Close
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
