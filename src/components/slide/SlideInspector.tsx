import { useId } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/NumericInput';
import { PanelSidebar } from '@/components/PanelSidebar';
import { SlideCommentsTextSection } from '@/components/slide/SlideCommentsTextSection';
import { SlideDrawingSection } from '@/components/slide/SlideDrawingSection';
import { type DrawState, SlideDrawSection } from '@/components/slide/SlideDrawSection';
import {
  type SlideEditingPrefs,
  SlideEditingSection,
} from '@/components/slide/SlideEditingSection';
import { SlideFileSection } from '@/components/slide/SlideFileSection';
import { SlideFontSection } from '@/components/slide/SlideFontSection';
import { SlideIllustrationsSection } from '@/components/slide/SlideIllustrationsSection';
import { type DrawTableState, SlideInsertSection } from '@/components/slide/SlideInsertSection';
import { SlideMediaSection } from '@/components/slide/SlideMediaSection';
import { SlideParagraphSection } from '@/components/slide/SlideParagraphSection';
import type { SlideTextMatch } from '@/lib/slide-editing';
import { CHART_TYPES } from '@/lib/slide-illustrations';
import { SLIDE_LAYOUTS, SLIDE_SIZES, SLIDE_THEMES } from '@/lib/slide-layouts';
import type { Slide, SlideDeck, SlideLayout, SlideShape } from '@/lib/slide-model';
import type { AlignMode, ArrangeMode } from '@/lib/slide-operations';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: control is passed as children
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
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
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function Num({
  label,
  value,
  step = 0.1,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  step?: number | undefined;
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

export interface SlideInspectorProps {
  deck: SlideDeck;
  slide: Slide;
  selected: SlideShape | null;
  onDeck: (patch: Partial<SlideDeck>) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onShape: (id: string, patch: Partial<SlideShape>) => void;
  onApplyLayout: (layout: SlideLayout) => void;
  onApplyTheme: (name: string) => void;
  onBackgroundToAll: () => void;
  onTransitionToAll: () => void;
  onArrange: (mode: ArrangeMode) => void;
  onAlign: (mode: AlignMode) => void;
  selectedIds: string[];
  onShapes: (shapes: SlideShape[]) => void;
  onInsertShape: (preset: string) => void;
  onSelectShapes: (ids: string[]) => void;
  editingPrefs: SlideEditingPrefs;
  onEditingPrefs: (prefs: SlideEditingPrefs) => void;
  findQuery: string;
  onFindQuery: (query: string) => void;
  onJumpToMatch: (match: SlideTextMatch) => void;
  historyLabels: { past: string[]; future: string[] };
  onHistoryJump: (steps: number) => void;
  repeatLabel: string;
  onRepeat: () => void;
  deckId: number | null;
  onNewSlide: () => void;
  onInsertShapeObject: (shape: SlideShape) => void;
  drawTable: DrawTableState;
  draw: DrawState;
  onDraw: (state: DrawState) => void;
  onDrawTable: (state: DrawTableState) => void;
  onFinishDrawTable: () => void;
  onReplaceDeck: (deck: SlideDeck) => void;
  onOpenPresentation: (id: number) => void;
  onSavedCopy: (id: number, updatedAt: string) => void;
}

export function SlideInspector(props: SlideInspectorProps) {
  const { deck, slide, selected } = props;
  const shape = (patch: Partial<SlideShape>) => {
    if (selected) props.onShape(selected.id, patch);
  };

  return (
    <PanelSidebar
      id="slide-inspector"
      side="right"
      defaultWidth={240}
      className="flex flex-col gap-4 overflow-y-auto border-l p-3 text-sm"
    >
      <SlideFileSection
        deck={deck}
        deckId={props.deckId}
        onDeck={props.onDeck}
        onReplaceDeck={props.onReplaceDeck}
        onOpen={props.onOpenPresentation}
        onSavedCopy={props.onSavedCopy}
      />
      <SlideInsertSection
        deck={deck}
        selected={selected}
        onNewSlide={props.onNewSlide}
        onInsertShape={props.onInsertShapeObject}
        onShape={props.onShape}
        onReplaceDeck={props.onReplaceDeck}
        drawTable={props.drawTable}
        onDrawTable={props.onDrawTable}
        onFinishDrawTable={props.onFinishDrawTable}
      />
      <SlideIllustrationsSection
        deck={deck}
        slide={slide}
        selected={selected}
        onInsertShape={props.onInsertShapeObject}
        onShape={props.onShape}
        onSlide={props.onSlide}
        onDeck={props.onDeck}
      />
      <SlideCommentsTextSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        selected={selected}
        onInsertShape={props.onInsertShapeObject}
        onShape={props.onShape}
        onSlide={props.onSlide}
        onDeck={props.onDeck}
      />
      <SlideMediaSection
        deck={deck}
        selected={selected}
        onInsertShape={props.onInsertShapeObject}
        onShape={props.onShape}
      />
      <SlideDrawSection
        slide={slide}
        selected={selected}
        draw={props.draw}
        onDraw={props.onDraw}
        onShapes={props.onShapes}
        onSelectShapes={props.onSelectShapes}
      />
      <SlideEditingSection
        deck={deck}
        slide={slide}
        prefs={props.editingPrefs}
        onPrefs={props.onEditingPrefs}
        findQuery={props.findQuery}
        onFindQuery={props.onFindQuery}
        onJumpToMatch={props.onJumpToMatch}
        onReplaceDeck={props.onReplaceDeck}
        onSelectShapes={props.onSelectShapes}
        historyLabels={props.historyLabels}
        onHistoryJump={props.onHistoryJump}
        repeatLabel={props.repeatLabel}
        onRepeat={props.onRepeat}
      />

      <section className="flex flex-col gap-2 border-t pt-3">
        <h3 className="font-medium">Slide</h3>
        <Field label="Layout">
          <select
            className={inputClass}
            value={slide.layout}
            onChange={(e) => props.onApplyLayout(e.target.value as SlideLayout)}
          >
            {SLIDE_LAYOUTS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Background">
          <ColorPicker
            value={slide.background}
            onChange={(c) => props.onSlide({ background: c })}
          />
        </Field>
        <button
          type="button"
          className="rounded-md border px-2 py-1"
          onClick={props.onBackgroundToAll}
        >
          Apply background to all
        </button>
        <Check
          label="Hide slide"
          checked={slide.hidden}
          onChange={(v) => props.onSlide({ hidden: v })}
        />
        <Field label="Transition">
          <select
            className={inputClass}
            value={slide.transition.kind}
            onChange={(e) =>
              props.onSlide({
                transition: {
                  ...slide.transition,
                  kind: e.target.value as Slide['transition']['kind'],
                },
              })
            }
          >
            {['none', 'fade', 'push', 'wipe', 'zoom', 'dissolve', 'split'].map((kind) => (
              <option key={kind} value={kind}>
                {kind[0].toUpperCase() + kind.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Num
          label="Transition duration"
          step={0.1}
          min={0}
          unit="s"
          value={slide.transition.durationMs / 1000}
          onChange={(v) =>
            props.onSlide({
              transition: { ...slide.transition, durationMs: v * 1000 },
            })
          }
        />
        <Num
          label="Advance after (0 = manual)"
          step={0.5}
          min={0}
          unit="s"
          value={slide.transition.advanceAfterMs / 1000}
          onChange={(v) =>
            props.onSlide({
              transition: { ...slide.transition, advanceAfterMs: v * 1000 },
            })
          }
        />
        <Check
          label="Advance on click"
          checked={slide.transition.advanceOnClick}
          onChange={(v) =>
            props.onSlide({ transition: { ...slide.transition, advanceOnClick: v } })
          }
        />
        <button
          type="button"
          className="rounded-md border px-2 py-1"
          onClick={props.onTransitionToAll}
        >
          Apply transition to all
        </button>
      </section>

      <section className="flex flex-col gap-2 border-t pt-3">
        <h3 className="font-medium">Deck</h3>
        <Field label="Theme">
          <select
            className={inputClass}
            value={deck.theme.name}
            onChange={(e) => props.onApplyTheme(e.target.value)}
          >
            {SLIDE_THEMES.map((theme) => (
              <option key={theme.name} value={theme.name}>
                {theme.name}
              </option>
            ))}
            {!SLIDE_THEMES.some((t) => t.name === deck.theme.name) && (
              <option value={deck.theme.name}>{deck.theme.name}</option>
            )}
          </select>
        </Field>
        <Field label="Slide size">
          <select
            className={inputClass}
            value={`${deck.widthIn}x${deck.heightIn}`}
            onChange={(e) => {
              const size = SLIDE_SIZES.find((s) => `${s.widthIn}x${s.heightIn}` === e.target.value);
              if (size) props.onDeck({ widthIn: size.widthIn, heightIn: size.heightIn });
            }}
          >
            {SLIDE_SIZES.map((size) => (
              <option key={size.label} value={`${size.widthIn}x${size.heightIn}`}>
                {size.label}
              </option>
            ))}
          </select>
        </Field>
        <Check
          label="Slide numbers"
          checked={deck.showSlideNumber}
          onChange={(v) => props.onDeck({ showSlideNumber: v })}
        />
        <Check
          label="Footer"
          checked={deck.showFooter}
          onChange={(v) => props.onDeck({ showFooter: v })}
        />
        {deck.showFooter && (
          <input
            className={inputClass}
            placeholder="Footer text"
            value={deck.footerText}
            onChange={(e) => props.onDeck({ footerText: e.target.value })}
          />
        )}
        <Check
          label="Date"
          checked={deck.showDate}
          onChange={(v) => props.onDeck({ showDate: v })}
        />
      </section>

      <SlideDrawingSection
        deck={deck}
        slide={slide}
        selected={selected}
        selectedIds={props.selectedIds}
        onShape={props.onShape}
        onShapes={props.onShapes}
        onInsertShape={props.onInsertShape}
        onSelectShapes={props.onSelectShapes}
        onArrange={props.onArrange}
      />
      {selected ? (
        <section className="flex flex-col gap-2 border-t pt-3">
          <h3 className="font-medium capitalize">{selected.name || selected.kind}</h3>
          {selected.kind !== 'table' && selected.kind !== 'chart' && (
            <Field label="Text">
              <textarea
                className={`${inputClass} min-h-16`}
                value={selected.text}
                onChange={(e) => shape({ text: e.target.value })}
              />
            </Field>
          )}
          {selected.kind === 'table' && selected.table && (
            <>
              <Field label="Cells (tab-separated rows)">
                <textarea
                  key={selected.id}
                  className={`${inputClass} min-h-24 font-mono text-xs`}
                  defaultValue={selected.table.rows.map((row) => row.join('\t')).join('\n')}
                  onBlur={(e) =>
                    shape({
                      table: {
                        ...selected.table,
                        rows: e.target.value.split('\n').map((line) => line.split('\t')),
                      } as SlideShape['table'],
                    })
                  }
                />
              </Field>
              <Check
                label="Header row"
                checked={selected.table.headerRow}
                onChange={(v) =>
                  shape({ table: { ...selected.table, headerRow: v } as SlideShape['table'] })
                }
              />
              <Check
                label="Banded rows"
                checked={selected.table.bandedRows}
                onChange={(v) =>
                  shape({ table: { ...selected.table, bandedRows: v } as SlideShape['table'] })
                }
              />
            </>
          )}
          {selected.kind === 'chart' && selected.chart && (
            <>
              <Field label="Chart type">
                <select
                  className={inputClass}
                  value={selected.chart.chartType}
                  onChange={(e) =>
                    shape({
                      chart: {
                        categories: selected.chart?.categories ?? [],
                        series: selected.chart?.series ?? [],
                        chartType: e.target.value as NonNullable<SlideShape['chart']>['chartType'],
                      },
                    })
                  }
                >
                  {CHART_TYPES.map((chart) => (
                    <option key={chart.id} value={chart.id}>
                      {chart.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Data (label, value per line)">
                <textarea
                  key={selected.id}
                  className={`${inputClass} min-h-24 font-mono text-xs`}
                  defaultValue={selected.chart.categories
                    .map((label, i) => `${label}, ${selected.chart?.series[0]?.values[i] ?? 0}`)
                    .join('\n')}
                  onBlur={(e) => {
                    const lines = e.target.value.split('\n').filter((l) => l.trim());
                    const categories = lines.map((l) => l.split(',')[0].trim());
                    const values = lines.map((l) => Number(l.split(',')[1]) || 0);
                    shape({
                      chart: {
                        ...selected.chart,
                        categories,
                        series: [
                          {
                            name: selected.chart?.series[0]?.name ?? 'Series 1',
                            color: selected.chart?.series[0]?.color ?? '#2563eb',
                            values,
                          },
                        ],
                      } as SlideShape['chart'],
                    });
                  }}
                />
              </Field>
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Num label="X (in)" step={0.01} value={selected.x} onChange={(v) => shape({ x: v })} />
            <Num label="Y (in)" step={0.01} value={selected.y} onChange={(v) => shape({ y: v })} />
            <Num
              label="Width (in)"
              step={0.01}
              min={0.05}
              value={selected.w}
              onChange={(v) => shape({ w: v })}
            />
            <Num
              label="Height (in)"
              step={0.01}
              min={0.02}
              value={selected.h}
              onChange={(v) => shape({ h: v })}
            />
            <Num
              label="Rotation (°)"
              step={1}
              value={selected.rotation}
              onChange={(v) => shape({ rotation: v })}
            />
            <Num
              label="Opacity"
              step={0.05}
              min={0}
              max={1}
              value={selected.opacity}
              onChange={(v) => shape({ opacity: v })}
            />
          </div>
          <SlideFontSection deck={deck} selected={selected} onShape={shape} />
          <SlideParagraphSection selected={selected} onShape={shape} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Vertical">
              <select
                className={inputClass}
                value={selected.valign}
                onChange={(e) => shape({ valign: e.target.value as SlideShape['valign'] })}
              >
                <option value="top">Top</option>
                <option value="middle">Middle</option>
                <option value="bottom">Bottom</option>
              </select>
            </Field>
          </div>
          <Field label="Hyperlink">
            <input
              className={inputClass}
              placeholder="https://…"
              value={selected.hyperlink}
              onChange={(e) => shape({ hyperlink: e.target.value })}
            />
          </Field>
          <Field label="Alt text">
            <input
              className={inputClass}
              value={selected.altText}
              onChange={(e) => shape({ altText: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            <Check
              label="Locked"
              checked={selected.locked}
              onChange={(v) => shape({ locked: v })}
            />
            <Check
              label="Hidden"
              checked={selected.hidden}
              onChange={(v) => shape({ hidden: v })}
            />
          </div>
          <h4 className="mt-1 font-medium">Entrance animation</h4>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Effect">
              <select
                className={inputClass}
                value={selected.animation.effect}
                onChange={(e) =>
                  shape({
                    animation: {
                      ...selected.animation,
                      effect: e.target.value as SlideShape['animation']['effect'],
                    },
                  })
                }
              >
                {['none', 'appear', 'fade', 'fly-in', 'zoom', 'wipe'].map((effect) => (
                  <option key={effect} value={effect}>
                    {effect}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Start">
              <select
                className={inputClass}
                value={selected.animation.start}
                onChange={(e) =>
                  shape({
                    animation: {
                      ...selected.animation,
                      start: e.target.value as SlideShape['animation']['start'],
                    },
                  })
                }
              >
                <option value="on-click">On click</option>
                <option value="with-previous">With previous</option>
                <option value="after-previous">After previous</option>
              </select>
            </Field>
            <Num
              label="Duration"
              step={0.1}
              min={0}
              unit="s"
              value={selected.animation.durationMs / 1000}
              onChange={(v) =>
                shape({ animation: { ...selected.animation, durationMs: v * 1000 } })
              }
            />
            <Num
              label="Delay"
              step={0.1}
              min={0}
              unit="s"
              value={selected.animation.delayMs / 1000}
              onChange={(v) => shape({ animation: { ...selected.animation, delayMs: v * 1000 } })}
            />
          </div>
        </section>
      ) : (
        <p className="border-t pt-3 text-muted-foreground">
          Select a shape to edit it. Double-click to edit text.
        </p>
      )}
    </PanelSidebar>
  );
}
