import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { cloneElement, isValidElement, type ReactElement, useId } from 'react';
import { NumericInput } from '@/components/NumericInput';
import { PanelSidebar } from '@/components/PanelSidebar';
import { SlideAnimationsSection } from '@/components/slide/SlideAnimationsSection';
import { SlideCommentsTextSection } from '@/components/slide/SlideCommentsTextSection';
import { SlideDesignSection } from '@/components/slide/SlideDesignSection';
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
import { SlideMastersSection } from '@/components/slide/SlideMastersSection';
import { SlideMediaSection } from '@/components/slide/SlideMediaSection';
import { SlideParagraphSection } from '@/components/slide/SlideParagraphSection';
import { SlideRecordSection } from '@/components/slide/SlideRecordSection';
import { SlideReviewSection } from '@/components/slide/SlideReviewSection';
import { SlideShowSection } from '@/components/slide/SlideShowSection';
import { SlideTransitionsSection } from '@/components/slide/SlideTransitionsSection';
import { SlideViewSection } from '@/components/slide/SlideViewSection';
import type { SlideTextMatch } from '@/lib/slide-editing';
import { CHART_TYPES } from '@/lib/slide-illustrations';
import { SLIDE_LAYOUTS } from '@/lib/slide-layouts';
import type { Slide, SlideDeck, SlideLayout, SlideShape } from '@/lib/slide-model';
import type { AlignMode, ArrangeMode } from '@/lib/slide-operations';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';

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
  onTransitionPreview: () => void;
  onArmTransitionPainter: (locked: boolean) => void;
  transitionPainterArmed: boolean;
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
  onPresent: (fromBeginning: boolean) => void;
  onRehearse: () => void;
  onOpenPresentation: (id: number) => void;
  onSavedCopy: (id: number, updatedAt: string) => void;
  onJumpToSlide?: (index: number) => void;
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
      className="flex flex-col gap-4 overflow-y-auto border-s p-3 text-sm"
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
      <SlideDesignSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        selected={selected}
        onReplaceDeck={props.onReplaceDeck}
        onSlide={props.onSlide}
        onShape={props.onShape}
      />
      <SlideTransitionsSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        onReplaceDeck={props.onReplaceDeck}
        onSlide={props.onSlide}
        onPreview={props.onTransitionPreview}
        onArmPainter={props.onArmTransitionPainter}
        painterArmed={props.transitionPainterArmed}
      />
      <SlideAnimationsSection
        deck={deck}
        slide={slide}
        selected={selected}
        onReplaceDeck={props.onReplaceDeck}
        onSelectShape={(id) => props.onSelectShapes([id])}
      />
      <SlideShowSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        onReplaceDeck={props.onReplaceDeck}
        onSlide={props.onSlide}
        onPresent={props.onPresent}
        onRehearse={props.onRehearse}
      />
      <SlideRecordSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        onReplaceDeck={props.onReplaceDeck}
        onSlide={props.onSlide}
      />
      <SlideReviewSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        selectedText={selected?.text ?? ''}
        onReplaceDeck={props.onReplaceDeck}
        onSlide={props.onSlide}
        onJumpToSlide={props.onJumpToSlide ?? (() => {})}
      />
      <SlideViewSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        selected={selected}
        onReplaceDeck={props.onReplaceDeck}
        onJumpToSlide={props.onJumpToSlide ?? (() => {})}
        onPresent={props.onPresent}
      />
      <SlideMastersSection
        deck={deck}
        slide={slide}
        slideIndex={Math.max(
          0,
          deck.slides.findIndex((s) => s.id === slide.id),
        )}
        selected={selected}
        onReplaceDeck={props.onReplaceDeck}
        onJumpToSlide={props.onJumpToSlide ?? (() => {})}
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
          <ChoiceSelect
            className={inputClass}
            value={slide.layout}
            onValueChange={(e) => props.onApplyLayout(e as SlideLayout)}
          >
            {SLIDE_LAYOUTS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </ChoiceSelect>
        </Field>
        <Check
          label="Hide slide"
          checked={slide.hidden}
          onChange={(v) => props.onSlide({ hidden: v })}
        />
      </section>

      <section className="flex flex-col gap-2 border-t pt-3">
        <h3 className="font-medium">Deck</h3>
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
          <Input
            className={inputClass}
            placeholder="Footer text"
            aria-label="Footer text"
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
              <Textarea
                className={`${inputClass} min-h-16`}
                value={selected.text}
                onChange={(e) => shape({ text: e.target.value })}
              />
            </Field>
          )}
          {selected.kind === 'table' && selected.table && (
            <>
              <Field label="Cells (tab-separated rows)">
                <Textarea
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
                <ChoiceSelect
                  className={inputClass}
                  value={selected.chart.chartType}
                  onValueChange={(e) =>
                    shape({
                      chart: {
                        categories: selected.chart?.categories ?? [],
                        series: selected.chart?.series ?? [],
                        chartType: e as NonNullable<SlideShape['chart']>['chartType'],
                      },
                    })
                  }
                >
                  {CHART_TYPES.map((chart) => (
                    <option key={chart.id} value={chart.id}>
                      {chart.title}
                    </option>
                  ))}
                </ChoiceSelect>
              </Field>
              <Field label="Data (label, value per line)">
                <Textarea
                  key={selected.id}
                  className={`${inputClass} min-h-24 font-mono text-xs`}
                  defaultValue={selected.chart.categories
                    .map((label, i) => `${label}, ${selected.chart?.series[0]?.values[i] ?? 0}`)
                    .join('\n')}
                  onBlur={(e) => {
                    const lines = e.target.value.split('\n').filter((l) => l.trim());
                    const categories = lines.map((l) => (l.split(',')[0] ?? '').trim());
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
              <ChoiceSelect
                className={inputClass}
                value={selected.valign}
                onValueChange={(e) => shape({ valign: e as SlideShape['valign'] })}
              >
                <option value="top">Top</option>
                <option value="middle">Middle</option>
                <option value="bottom">Bottom</option>
              </ChoiceSelect>
            </Field>
          </div>
          <Field label="Hyperlink">
            <Input
              className={inputClass}
              placeholder="https://…"
              aria-label="Hyperlink address"
              value={selected.hyperlink}
              onChange={(e) => shape({ hyperlink: e.target.value })}
            />
          </Field>
          <Field label="Alt text">
            <Input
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
              <ChoiceSelect
                className={inputClass}
                value={selected.animation.effect}
                onValueChange={(e) =>
                  shape({
                    animation: {
                      ...selected.animation,
                      effect: e as SlideShape['animation']['effect'],
                    },
                  })
                }
              >
                {['none', 'appear', 'fade', 'fly-in', 'zoom', 'wipe'].map((effect) => (
                  <option key={effect} value={effect}>
                    {effect}
                  </option>
                ))}
              </ChoiceSelect>
            </Field>
            <Field label="Start">
              <ChoiceSelect
                className={inputClass}
                value={selected.animation.start}
                onValueChange={(e) =>
                  shape({
                    animation: {
                      ...selected.animation,
                      start: e as SlideShape['animation']['start'],
                    },
                  })
                }
              >
                <option value="on-click">On click</option>
                <option value="with-previous">With previous</option>
                <option value="after-previous">After previous</option>
              </ChoiceSelect>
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
