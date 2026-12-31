import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
} from '../../functions/slide-animations';
import type {
  Slide,
  SlideAnimationEntry,
  SlideDeck,
  SlideShape,
} from '../../functions/slide-model';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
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

  // Animation Painter: next different selection receives the copy. It
  // fires only on selection change; slide/replaceSlide/selected are read
  // latest via ref so deck edits do not re-apply the paint.
  const selectedId = selected?.id;
  const painterSourceRef = useRef({ slide, replaceSlide, selected });
  painterSourceRef.current = { slide, replaceSlide, selected };
  useEffect(() => {
    void selectedId;
    const painter = painterRef.current;
    const {
      slide: latestSlide,
      replaceSlide: latestReplaceSlide,
      selected: latestSelected,
    } = painterSourceRef.current;
    if (!painter || !latestSelected || latestSelected.id === painter.fromId) return;
    latestReplaceSlide(paintAnimations(latestSlide, painter.fromId, latestSelected.id));
    if (!painter.locked) {
      painterRef.current = null;
      setPainterArmed(false);
    } else {
      painterRef.current = { fromId: painter.fromId, locked: true };
    }
  }, [selectedId]);

  const pane = animationPane(slide);
  const timing = animationTimingSummary(slide);
  const entries = selected ? effectiveAnimations(selected) : [];
  const entry: SlideAnimationEntry | undefined =
    entries.find((e) => e.id === entryId) ?? entries[0];
  const pathPointIds = usePositionalRowIds(entry?.id ?? null, entry?.pathPoints.length ?? 0);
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
          <Button
            variant="secondary"
            size="sm"
            key={c.id}
            type="button"
            aria-pressed={category === c.id}
            data-highlight-active={category === c.id || undefined}
            className={`${buttonClass} ${category === c.id ? 'font-medium' : ''}`}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </Button>
        ))}
      </div>
      <div className="flex gap-1">
        <Input
          className={inputClass}
          placeholder={t('slide.animationSearch', { defaultValue: 'Search effects' })}
          aria-label={t('slide.animationSearch', { defaultValue: 'Search effects' })}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ChoiceSelect
          aria-label={t('a11y.animationTier')}
          className={inputClass}
          value={tier}
          onValueChange={(e) => setTier(e)}
        >
          <option value="all">All tiers</option>
          <option value="basic">Basic</option>
          <option value="subtle">Subtle</option>
          <option value="moderate">Moderate</option>
          <option value="exciting">Exciting</option>
        </ChoiceSelect>
      </div>
      <div className="grid max-h-44 grid-cols-2 gap-1 overflow-y-auto">
        {gallery.map((effect) => (
          <Button
            variant="outline"
            size="sm"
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
          </Button>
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
          <Button
            variant="secondary"
            size="sm"
            key={row.entry.id}
            type="button"
            aria-pressed={entry?.id === row.entry.id && selected?.id === row.shapeId}
            data-highlight-active={
              (entry?.id === row.entry.id && selected?.id === row.shapeId) || undefined
            }
            className={`${buttonClass} ${
              entry?.id === row.entry.id && selected?.id === row.shapeId ? 'font-medium' : ''
            }`}
            onClick={() => {
              props.onSelectShape(row.shapeId);
              setEntryId(row.entry.id);
            }}
          >
            <span className="me-1 inline-flex h-5 w-5 items-center justify-center rounded-full border text-xs">
              {row.clickGroup < 0 ? '⚡' : row.clickGroup}
            </span>
            {row.label} — {row.shapeName}
            <span className="block text-xs text-muted-foreground">
              {row.entry.category} · {animationSummary(row.entry)}
            </span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            setPreviewStep(timing.clickSteps);
            setPreviewNonce((n) => n + 1);
          }}
        >
          ▶ {t('slide.animationPreviewAll', { defaultValue: 'Preview all' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const row = pane.find((r) => r.entry.id === entry?.id);
            setPreviewStep(row ? Math.max(0, row.clickGroup) : 0);
            setPreviewNonce((n) => n + 1);
          }}
        >
          ▶ {t('slide.animationPreviewFrom', { defaultValue: 'Play from selected' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => setPreviewStep(null)}
        >
          ■ {t('slide.animationStop', { defaultValue: 'Stop' })}
        </Button>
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
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(reorderAnimation(slide, selected.id, entry.id, -1))}
            >
              ↑ Earlier
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(reorderAnimation(slide, selected.id, entry.id, 1))}
            >
              ↓ Later
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(removeAnimation(slide, selected.id, entry.id))}
            >
              Remove
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(removeAllAnimations(slide, selected.id))}
            >
              Remove all on object
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => replaceSlide(removeAllAnimations(slide))}
            >
              Remove all on slide
            </Button>
            <Button
              variant="secondary"
              size="sm"
              type="button"
              aria-pressed={painterArmed}
              data-highlight-active={painterArmed || undefined}
              className={`${buttonClass} ${painterArmed ? 'font-medium' : ''}`}
              onClick={(e) => {
                painterRef.current = { fromId: selected.id, locked: e.detail === 2 };
                setPainterArmed(true);
              }}
            >
              🖌 Animation Painter
            </Button>
          </div>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Change effect (keeps timing)
            <ChoiceSelect
              className={inputClass}
              value={`${entry.category}:${entry.effect}`}
              onValueChange={(e) => {
                const [cat, effect] = e.split(':') as [AnimationCategory, string];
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
            </ChoiceSelect>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Start
              <ChoiceSelect
                className={inputClass}
                value={entry.start}
                onValueChange={(e) => patch({ start: e as SlideAnimationEntry['start'] })}
              >
                <option value="on-click">On Click</option>
                <option value="with-previous">With Previous</option>
                <option value="after-previous">After Previous</option>
              </ChoiceSelect>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Direction
              <ChoiceSelect
                className={inputClass}
                value={entry.direction}
                onValueChange={(e) => patch({ direction: e as SlideAnimationEntry['direction'] })}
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
              </ChoiceSelect>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Sequence
              <ChoiceSelect
                className={inputClass}
                value={entry.sequence}
                onValueChange={(e) => patch({ sequence: e as SlideAnimationEntry['sequence'] })}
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
              </ChoiceSelect>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Repeat
              <ChoiceSelect
                className={inputClass}
                value={String(entry.repeatCount)}
                onValueChange={(e) => patch({ repeatCount: Number(e) })}
              >
                <option value="0">Once</option>
                <option value="1">2 times</option>
                <option value="2">3 times</option>
                <option value="4">5 times</option>
                <option value="-1">Until next click</option>
                <option value="-2">Until end of slide</option>
              </ChoiceSelect>
            </label>
            <label
              htmlFor={`slide-anim-duration-${entry.id}`}
              className="flex flex-col gap-1 text-xs text-muted-foreground"
            >
              Duration (s)
              <NumericInput
                id={`slide-anim-duration-${entry.id}`}
                aria-label="Duration seconds"
                value={entry.durationMs / 1000}
                step={0.25}
                min={0}
                max={60}
                onChange={(v) => patch({ durationMs: Math.round(v * 1000) })}
              />
            </label>
            <label
              htmlFor={`slide-anim-delay-${entry.id}`}
              className="flex flex-col gap-1 text-xs text-muted-foreground"
            >
              Delay (s)
              <NumericInput
                id={`slide-anim-delay-${entry.id}`}
                aria-label="Delay seconds"
                value={entry.delayMs / 1000}
                step={0.25}
                min={0}
                max={60}
                onChange={(v) => patch({ delayMs: Math.round(v * 1000) })}
              />
            </label>
            <label
              htmlFor={`slide-anim-smooth-start-${entry.id}`}
              className="flex flex-col gap-1 text-xs text-muted-foreground"
            >
              Smooth start %
              <NumericInput
                id={`slide-anim-smooth-start-${entry.id}`}
                aria-label="Smooth start"
                value={entry.smoothStartPct}
                step={5}
                min={0}
                max={100}
                onChange={(v) => patch({ smoothStartPct: v })}
              />
            </label>
            <label
              htmlFor={`slide-anim-smooth-end-${entry.id}`}
              className="flex flex-col gap-1 text-xs text-muted-foreground"
            >
              Smooth end %
              <NumericInput
                id={`slide-anim-smooth-end-${entry.id}`}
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
                <Checkbox checked={entry[key]} onCheckedChange={(e) => patch({ [key]: e })} />
                {label}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              After animation
              <ChoiceSelect
                className={inputClass}
                value={entry.afterEffect}
                onValueChange={(e) =>
                  patch({ afterEffect: e as SlideAnimationEntry['afterEffect'] })
                }
              >
                <option value="none">Don't dim</option>
                <option value="dim">Dim</option>
                <option value="hide-after">Hide after animation</option>
                <option value="hide-next-click">Hide on next click</option>
              </ChoiceSelect>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Sound
              <ChoiceSelect
                className={inputClass}
                value={entry.sound}
                onValueChange={(e) => patch({ sound: e })}
              >
                {ANIMATION_SOUNDS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Trigger
              <ChoiceSelect
                className={inputClass}
                value={entry.triggerKind}
                onValueChange={(e) =>
                  patch({ triggerKind: e as SlideAnimationEntry['triggerKind'] })
                }
              >
                <option value="none">None</option>
                <option value="click-shape">On click of object</option>
                <option value="bookmark">On bookmark</option>
              </ChoiceSelect>
            </label>
            {entry.triggerKind === 'click-shape' && (
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Trigger object
                <ChoiceSelect
                  className={inputClass}
                  value={entry.triggerShapeId}
                  onValueChange={(e) => patch({ triggerShapeId: e })}
                >
                  <option value="">Choose…</option>
                  {slide.shapes
                    .filter((s) => s.id !== selected.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name || s.text.split('\n')[0] || s.kind}
                      </option>
                    ))}
                </ChoiceSelect>
              </label>
            )}
            {entry.triggerKind === 'bookmark' && (
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Bookmark
                <Input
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
                <Button
                  variant="outline"
                  size="sm"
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
                </Button>
                <Button
                  variant="outline"
                  size="sm"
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
                </Button>
                <Button
                  variant="outline"
                  size="sm"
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
                </Button>
                <Button
                  variant="outline"
                  size="sm"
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
                </Button>
                <Button
                  variant="outline"
                  size="sm"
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
                </Button>
              </div>
              {entry.pathPoints.map((point, i) => (
                <div key={pathPointIds[i]} className="flex items-center gap-1 text-xs">
                  <span className="w-6">{i + 1}</span>
                  <NumericInput
                    id={`slide-anim-point-${i}-x`}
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
                    id={`slide-anim-point-${i}-y`}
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
            </div>
          )}
        </>
      )}
    </section>
  );
}
