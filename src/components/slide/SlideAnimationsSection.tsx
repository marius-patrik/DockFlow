import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import {
  ANIMATION_CATALOGUE,
  ANIMATION_SOUNDS,
  type AnimationCategory,
  addAnimation,
  animationPane,
  animationSummary,
  animationTimingSummary,
  changeAnimation,
  editMotionPath,
  effectiveAnimations,
  paintAnimations,
  patchAnimation,
  removeAllAnimations,
  removeAnimation,
  reorderAnimation,
  shapePlayback,
  validateTrigger,
} from '@/lib/slide-animations';
import type { Slide, SlideAnimationEntry, SlideDeck, SlideShape } from '@/lib/slide-model';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass = 'rounded-md border px-2 py-1 text-left text-sm hover:bg-accent';

/**
 * Pair each item with a content-derived React key, disambiguating
 * exact duplicates by occurrence. Keeps keys stable across renders
 * for the same list contents without using the array index as key.
 */
function keyedByOccurrence<T>(items: readonly T[], keyOf: (item: T) => string) {
  const seen = new Map<string, number>();
  return items.map((item, index) => {
    const base = keyOf(item);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return { item, index, key: occurrence === 0 ? base : `${base}#${occurrence}` };
  });
}

export interface SlideAnimationsSectionProps {
  deck: SlideDeck;
  slide: Slide;
  selected: SlideShape | null;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSelectShape: (id: string) => void;
}

const CATEGORIES: { id: AnimationCategory; label: string }[] = [
  { id: 'entrance', label: 'Entrance' },
  { id: 'emphasis', label: 'Emphasis' },
  { id: 'exit', label: 'Exit' },
  { id: 'path', label: 'Motion Paths' },
];

/** Animations (slice 17, §7): gallery, pane, options, timing,
 * enhancement, triggers, motion-path editing, preview, painter. */
export function SlideAnimationsSection(props: SlideAnimationsSectionProps) {
  const { t } = useTranslation();
  const { deck, slide, selected } = props;
  const [category, setCategory] = useState<AnimationCategory>('entrance');
  const [tier, setTier] = useState('all');
  const [query, setQuery] = useState('');
  const [entryId, setEntryId] = useState('');
  const [previewStep, setPreviewStep] = useState<number | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const painterRef = useRef<{ fromId: string; locked: boolean } | null>(null);
  const [painterArmed, setPainterArmed] = useState(false);

  const replaceSlide = (next: Slide) =>
    props.onReplaceDeck({
      ...deck,
      slides: deck.slides.map((sl) => (sl.id === slide.id ? next : sl)),
    });

  // Animation Painter: next different selection receives the copy.
  // biome-ignore lint/correctness/useExhaustiveDependencies: painter fires only on selection change; slide/replaceSlide are read at that moment, adding them would re-apply on every deck edit
  // Keyed to the selected shape id only: painting replaces the slide
  // (and the selected shape object), so depending on slide/selected/
  // replaceSlide would re-run the painter after its own write. The
  // latest slide/replaceSlide are read through refs instead.
  const selectedId = selected?.id;
  const slideRef = useRef(slide);
  slideRef.current = slide;
  const replaceSlideRef = useRef(replaceSlide);
  replaceSlideRef.current = replaceSlide;
  useEffect(() => {
    const painter = painterRef.current;
    if (!painter || !selectedId || selectedId === painter.fromId) return;
    replaceSlideRef.current(paintAnimations(slideRef.current, painter.fromId, selectedId));
    if (!painter.locked) {
      painterRef.current = null;
      setPainterArmed(false);
    } else {
      painterRef.current = { fromId: painter.fromId, locked: true };
    }
  }, [selected?.id]);
  }, [selectedId]);

  const pane = animationPane(slide);
  const timing = animationTimingSummary(slide);
  const entries = selected ? effectiveAnimations(selected) : [];
  const entry: SlideAnimationEntry | undefined =
    entries.find((e) => e.id === entryId) ?? entries[0];
  const gallery = ANIMATION_CATALOGUE.filter(
    (e) =>
      e.category === category &&
      (tier === 'all' || e.tier === tier) &&
      e.label.toLowerCase().includes(query.toLowerCase()),
  );

  const patch = (p: Partial<SlideAnimationEntry>) => {
    if (selected && entry) replaceSlide(patchAnimation(slide, selected.id, entry.id, p));
  };

  const preview = selected
    ? shapePlayback(slide, selected, previewStep ?? timing.clickSteps)
    : null;

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.animations', { defaultValue: 'Animations' })}</h3>
      <p className="text-xs text-muted-foreground">
        {timing.effectCount} effects · {timing.clickSteps} click steps ·{' '}
        {(timing.totalMs / 1000).toFixed(1)}s
      </p>

      <div className="flex flex-wrap gap-1">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={category === c.id}
            className={`${buttonClass} ${category === c.id ? 'bg-accent font-medium' : ''}`}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="flex gap-1">
        <input
          className={inputClass}
          placeholder={t('slide.animationSearch', { defaultValue: 'Search effects' })}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className={inputClass} value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="all">All tiers</option>
          <option value="basic">Basic</option>
          <option value="subtle">Subtle</option>
          <option value="moderate">Moderate</option>
          <option value="exciting">Exciting</option>
        </select>
      </div>
      <div className="grid max-h-44 grid-cols-2 gap-1 overflow-y-auto">
        {gallery.map((effect) => (
          <button
            key={effect.id}
            type="button"
            disabled={!selected}
            className={buttonClass}
            onClick={() => {
              if (!selected) return;
              replaceSlide(addAnimation(slide, selected.id, category, effect.id));
            }}
          >
            {effect.label}
            <span className="block text-xs text-muted-foreground">{effect.tier}</span>
          </button>
        ))}
      </div>
      {!selected && (
        <p className="text-xs text-muted-foreground">
          {t('slide.animationSelect', { defaultValue: 'Select an object to animate it.' })}
        </p>
      )}

      <h4 className="font-medium">
        {t('slide.animationPane', { defaultValue: 'Animation Pane' })}
      </h4>
      <div className="flex flex-col gap-1">
        {pane.length === 0 && <p className="text-xs text-muted-foreground">No animations yet.</p>}
        {pane.map((row) => (
          <button
            key={row.entry.id}
            type="button"
            aria-pressed={entry?.id === row.entry.id && selected?.id === row.shapeId}
            className={`${buttonClass} ${
              entry?.id === row.entry.id && selected?.id === row.shapeId
                ? 'bg-accent font-medium'
                : ''
            }`}
            onClick={() => {
              props.onSelectShape(row.shapeId);
              setEntryId(row.entry.id);
            }}
          >
            <span className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full border text-xs">
              {row.clickGroup < 0 ? '⚡' : row.clickGroup}
            </span>
            {row.label} — {row.shapeName}
            <span className="block text-xs text-muted-foreground">
              {row.entry.category} · {animationSummary(row.entry)}
            </span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            setPreviewStep(timing.clickSteps);
            setPreviewNonce((n) => n + 1);
          }}
        >
          ▶ {t('slide.animationPreviewAll', { defaultValue: 'Preview all' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            const row = pane.find((r) => r.entry.id === entry?.id);
            setPreviewStep(row ? Math.max(0, row.clickGroup) : 0);
            setPreviewNonce((n) => n + 1);
          }}
        >
          ▶ {t('slide.animationPreviewFrom', { defaultValue: 'Play from selected' })}
        </button>
        <button type="button" className={buttonClass} onClick={() => setPreviewStep(null)}>
          ■ {t('slide.animationStop', { defaultValue: 'Stop' })}
        </button>
      </div>
      {selected && preview && previewStep !== null && (
        <div className="flex h-20 items-center justify-center overflow-hidden rounded-md border">
          <style>{preview.keyframes}</style>
          <div
            key={previewNonce}
            className="max-w-full truncate px-2 text-sm font-medium"
            style={{
              opacity: preview.visible ? (preview.dimmed ? 0.4 : 1) : 0,
              animation: preview.animation,
              ...(preview.offsetPath ? { offsetPath: preview.offsetPath } : {}),
            }}
          >
            {selected.text.split('\n')[0] || selected.kind}
          </div>
        </div>
      )}

      {selected && entry && (
        <>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(reorderAnimation(slide, selected.id, entry.id, -1))}
            >
              ↑ Earlier
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(reorderAnimation(slide, selected.id, entry.id, 1))}
            >
              ↓ Later
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(removeAnimation(slide, selected.id, entry.id))}
            >
              Remove
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(removeAllAnimations(slide, selected.id))}
            >
              Remove all on object
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(removeAllAnimations(slide))}
            >
              Remove all on slide
            </button>
            <button
              type="button"
              aria-pressed={painterArmed}
              className={`${buttonClass} ${painterArmed ? 'bg-accent font-medium' : ''}`}
              onClick={(e) => {
                painterRef.current = { fromId: selected.id, locked: e.detail === 2 };
                setPainterArmed(true);
              }}
            >
              🖌 Animation Painter
            </button>
          </div>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Change effect (keeps timing)
            <select
              className={inputClass}
              value={`${entry.category}:${entry.effect}`}
              onChange={(e) => {
                const [cat, effect] = e.target.value.split(':') as [AnimationCategory, string];
                replaceSlide(changeAnimation(slide, selected.id, entry.id, cat, effect));
              }}
            >
              {ANIMATION_CATALOGUE.map((effect) => (
                <option
                  key={`${effect.category}:${effect.id}`}
                  value={`${effect.category}:${effect.id}`}
                >
                  {effect.category}: {effect.label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Start
              <select
                className={inputClass}
                value={entry.start}
                onChange={(e) => patch({ start: e.target.value as SlideAnimationEntry['start'] })}
              >
                <option value="on-click">On Click</option>
                <option value="with-previous">With Previous</option>
                <option value="after-previous">After Previous</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Direction
              <select
                className={inputClass}
                value={entry.direction}
                onChange={(e) =>
                  patch({ direction: e.target.value as SlideAnimationEntry['direction'] })
                }
              >
                {[
                  'none',
                  'left',
                  'right',
                  'top',
                  'bottom',
                  'horizontal',
                  'vertical',
                  'in',
                  'out',
                  'clockwise',
                  'counterclockwise',
                ].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Sequence
              <select
                className={inputClass}
                value={entry.sequence}
                onChange={(e) =>
                  patch({ sequence: e.target.value as SlideAnimationEntry['sequence'] })
                }
              >
                {[
                  'as-one',
                  'all-at-once',
                  'by-word',
                  'by-letter',
                  'by-paragraph',
                  'by-level',
                  'by-series',
                  'by-category',
                  'by-element',
                  'one-by-one',
                ].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Repeat
              <select
                className={inputClass}
                value={String(entry.repeatCount)}
                onChange={(e) => patch({ repeatCount: Number(e.target.value) })}
              >
                <option value="0">Once</option>
                <option value="1">2 times</option>
                <option value="2">3 times</option>
                <option value="4">5 times</option>
                <option value="-1">Until next click</option>
                <option value="-2">Until end of slide</option>
              </select>
            </label>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: control is nested */}
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Duration (s)
              <NumericInput
                aria-label="Duration seconds"
                value={entry.durationMs / 1000}
                step={0.25}
                min={0}
                max={60}
                onChange={(v) => patch({ durationMs: Math.round(v * 1000) })}
              />
            </label>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: control is nested */}
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Delay (s)
              <NumericInput
                aria-label="Delay seconds"
                value={entry.delayMs / 1000}
                step={0.25}
                min={0}
                max={60}
                onChange={(v) => patch({ delayMs: Math.round(v * 1000) })}
              />
            </label>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: control is nested */}
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Smooth start %
              <NumericInput
                aria-label="Smooth start"
                value={entry.smoothStartPct}
                step={5}
                min={0}
                max={100}
                onChange={(v) => patch({ smoothStartPct: v })}
              />
            </label>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: control is nested */}
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Smooth end %
              <NumericInput
                aria-label="Smooth end"
                value={entry.smoothEndPct}
                step={5}
                min={0}
                max={100}
                onChange={(v) => patch({ smoothEndPct: v })}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            {(
              [
                ['rewind', 'Rewind when done'],
                ['autoReverse', 'Auto-reverse'],
                ['bounceEnd', 'Bounce end'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={entry[key]}
                  onChange={(e) => patch({ [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              After animation
              <select
                className={inputClass}
                value={entry.afterEffect}
                onChange={(e) =>
                  patch({ afterEffect: e.target.value as SlideAnimationEntry['afterEffect'] })
                }
              >
                <option value="none">Don't dim</option>
                <option value="dim">Dim</option>
                <option value="hide-after">Hide after animation</option>
                <option value="hide-next-click">Hide on next click</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Sound
              <select
                className={inputClass}
                value={entry.sound}
                onChange={(e) => patch({ sound: e.target.value })}
              >
                {ANIMATION_SOUNDS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Trigger
              <select
                className={inputClass}
                value={entry.triggerKind}
                onChange={(e) =>
                  patch({ triggerKind: e.target.value as SlideAnimationEntry['triggerKind'] })
                }
              >
                <option value="none">None</option>
                <option value="click-shape">On click of object</option>
                <option value="bookmark">On bookmark</option>
              </select>
            </label>
            {entry.triggerKind === 'click-shape' && (
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Trigger object
                <select
                  className={inputClass}
                  value={entry.triggerShapeId}
                  onChange={(e) => patch({ triggerShapeId: e.target.value })}
                >
                  <option value="">Choose…</option>
                  {slide.shapes
                    .filter((s) => s.id !== selected.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name || s.text.split('\n')[0] || s.kind}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {entry.triggerKind === 'bookmark' && (
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Bookmark
                <input
                  className={inputClass}
                  value={entry.triggerBookmark}
                  onChange={(e) => patch({ triggerBookmark: e.target.value })}
                />
              </label>
            )}
          </div>
          {validateTrigger(slide, entry) && (
            <p className="text-xs text-muted-foreground">{validateTrigger(slide, entry)}</p>
          )}
          {entry.category === 'path' && (
            <div className="flex flex-col gap-1">
              <p className="text-xs text-muted-foreground">
                Path points: {entry.pathPoints.length}
                {entry.pathClosed ? ' · closed' : ' · open'}
                {entry.pathOriginLocked ? ' · origin locked' : ''}
              </p>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() =>
                    replaceSlide(
                      patchAnimation(
                        slide,
                        selected.id,
                        entry.id,
                        editMotionPath(entry, { op: 'reverse' }),
                      ),
                    )
                  }
                >
                  Reverse path
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() =>
                    replaceSlide(
                      patchAnimation(
                        slide,
                        selected.id,
                        entry.id,
                        editMotionPath(entry, { op: 'toggleClosed' }),
                      ),
                    )
                  }
                >
                  {entry.pathClosed ? 'Open path' : 'Close path'}
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() =>
                    replaceSlide(
                      patchAnimation(
                        slide,
                        selected.id,
                        entry.id,
                        editMotionPath(entry, { op: 'toggleOriginLocked' }),
                      ),
                    )
                  }
                >
                  {entry.pathOriginLocked ? 'Unlock origin' : 'Lock origin'}
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const last = entry.pathPoints.at(-1) ?? { x: 0, y: 0 };
                    replaceSlide(
                      patchAnimation(
                        slide,
                        selected.id,
                        entry.id,
                        editMotionPath(entry, {
                          op: 'add',
                          afterIndex: entry.pathPoints.length - 1,
                          x: last.x + 0.5,
                          y: last.y + 0.5,
                        }),
                      ),
                    );
                  }}
                >
                  Add point
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() =>
                    replaceSlide(
                      patchAnimation(
                        slide,
                        selected.id,
                        entry.id,
                        editMotionPath(entry, { op: 'remove', index: entry.pathPoints.length - 1 }),
                      ),
                    )
                  }
                >
                  Remove point
                </button>
              </div>
              {entry.pathPoints.map((point, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: path points are edited by position, coordinates may repeat
                <div key={i} className="flex items-center gap-1 text-xs">
                  <span className="w-6">{i + 1}</span>
                  <NumericInput
                    aria-label={`Point ${i + 1} x`}
                    value={point.x}
                    step={0.25}
                    onChange={(v) =>
                      replaceSlide(
                        patchAnimation(
                          slide,
                          selected.id,
                          entry.id,
                          editMotionPath(entry, { op: 'move', index: i, x: v, y: point.y }),
                        ),
                      )
                    }
                  />
                  <NumericInput
                    aria-label={`Point ${i + 1} y`}
                    value={point.y}
                    step={0.25}
                    onChange={(v) =>
                      replaceSlide(
                        patchAnimation(
                          slide,
                          selected.id,
                          entry.id,
                          editMotionPath(entry, { op: 'move', index: i, x: point.x, y: v }),
                        ),
                      )
                    }
                  />
                </div>
              ))}
              {keyedByOccurrence(entry.pathPoints, () => `${entry.id}-point`).map(
                ({ item: point, index: i, key }) => (
                  <div key={key} className="flex items-center gap-1 text-xs">
                    <span className="w-6">{i + 1}</span>
                    <NumericInput
                      aria-label={`Point ${i + 1} x`}
                      value={point.x}
                      step={0.25}
                      onChange={(v) =>
                        replaceSlide(
                          patchAnimation(
                            slide,
                            selected.id,
                            entry.id,
                            editMotionPath(entry, { op: 'move', index: i, x: v, y: point.y }),
                          ),
                        )
                      }
                    />
                      aria-label={`Point ${i + 1} y`}
                      value={point.y}
                            editMotionPath(entry, { op: 'move', index: i, x: point.x, y: v }),
                  </div>
                ),
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
