import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { applyTransitionToAll } from '@dockflow/plugin-slide/functions/apply-transition-to-all';
import { applyTransitionToSection } from '@dockflow/plugin-slide/functions/apply-transition-to-section';
import { blankTransition } from '@dockflow/plugin-slide/functions/blank-transition';
import { morphPairing } from '@dockflow/plugin-slide/functions/morph-pairing';
import { normalizeTransition } from '@dockflow/plugin-slide/functions/normalize-transition';
import { transitionInfo } from '@dockflow/plugin-slide/functions/transition-info';
import { transitionSummary } from '@dockflow/plugin-slide/functions/transition-summary';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  Slide,
  SlideDeck,
  SlideTransition,
  TransitionKind,
} from '../../functions/slide-model';
import { TRANSITION_CATALOGUE, TRANSITION_SOUNDS } from '../../functions/slide-transitions';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface SlideTransitionsSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onPreview: () => void;
  onArmPainter: (locked: boolean) => void;
  painterArmed: boolean;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Transitions (slice 16, §6): gallery, effect options, timing,
 * sound, preview, painter, reduced motion. */
export function SlideTransitionsSection(props: SlideTransitionsSectionProps) {
  const { t } = useTranslation();
  const { deck, slide } = props;
  const tr = normalizeTransition(slide.transition);
  const info = transitionInfo(tr.kind);
  const soundRef = useRef<HTMLInputElement>(null);
  const pairing = morphPairing(deck).find((p) => p.index === props.slideIndex);

  const set = (patch: Partial<SlideTransition>) => {
    const next = normalizeTransition({ ...tr, ...patch });
    props.onSlide({ transition: next });
    if (deck.transitionAutoPreview && patch.kind) props.onPreview();
  };

  const gallery = (category: 'subtle' | 'exciting') => (
    <div className="grid grid-cols-3 gap-1">
      {TRANSITION_CATALOGUE.filter((c) => c.category === category).map((c) => (
        <Button
          variant="secondary"
          size="sm"
          key={c.kind}
          type="button"
          aria-pressed={tr.kind === c.kind}
          data-highlight-active={tr.kind === c.kind || undefined}
          className={`${buttonClass} ${tr.kind === c.kind ? 'font-medium' : ''}`}
          onClick={() => set({ kind: c.kind as TransitionKind })}
        >
          {c.label}
        </Button>
      ))}
    </div>
  );

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.transitions', { defaultValue: 'Transitions' })}</h3>
      <p className="text-xs text-muted-foreground">{transitionSummary(tr)}</p>
      <Button
        variant="secondary"
        size="sm"
        type="button"
        aria-pressed={tr.kind === 'none'}
        data-highlight-active={tr.kind === 'none' || undefined}
        className={`${buttonClass} ${tr.kind === 'none' ? 'font-medium' : ''}`}
        onClick={() => set(blankTransition())}
      >
        {t('slide.transitionNone', { defaultValue: 'None' })}
      </Button>
      <h4 className="text-xs font-medium text-muted-foreground">
        {t('slide.transitionSubtle', { defaultValue: 'Subtle' })}
      </h4>
      {gallery('subtle')}
      <h4 className="text-xs font-medium text-muted-foreground">
        {t('slide.transitionExciting', { defaultValue: 'Exciting' })}
      </h4>
      {gallery('exciting')}
      {pairing && <p className="text-xs text-muted-foreground">{pairing.note}</p>}

      {(info.options.includes('direction') || info.options.includes('directionDiag')) && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.transitionDirection', { defaultValue: 'Direction (from)' })}
          </span>
          <select
            className={inputClass}
            value={tr.direction}
            onChange={(e) => set({ direction: e.target.value as SlideTransition['direction'] })}
          >
            {['left', 'right', 'top', 'bottom', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight']
              .filter((d) => info.options.includes('directionDiag') || d.length <= 6)
              .map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
          </select>
        </label>
      )}
      {info.options.includes('orientation') && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.transitionOrientation', { defaultValue: 'Orientation' })}
          </span>
          <select
            className={inputClass}
            value={tr.orientation}
            onChange={(e) => set({ orientation: e.target.value as SlideTransition['orientation'] })}
          >
            <option value="horizontal">Horizontal</option>
            <option value="vertical">Vertical</option>
          </select>
        </label>
      )}
      {info.options.includes('inOut') && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.transitionInOut', { defaultValue: 'In / Out' })}
          </span>
          <select
            className={inputClass}
            value={tr.inOut}
            onChange={(e) => set({ inOut: e.target.value as SlideTransition['inOut'] })}
          >
            <option value="out">Out</option>
            <option value="in">In</option>
          </select>
        </label>
      )}
      {info.options.includes('shape') && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.transitionShape', { defaultValue: 'Shape' })}
          </span>
          <select
            className={inputClass}
            value={tr.shape}
            onChange={(e) => set({ shape: e.target.value as SlideTransition['shape'] })}
          >
            {['circle', 'diamond', 'plus', 'box'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      )}
      {info.options.includes('pattern') && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.transitionPattern', { defaultValue: 'Pattern' })}
          </span>
          <select
            className={inputClass}
            value={tr.pattern}
            onChange={(e) => set({ pattern: e.target.value as SlideTransition['pattern'] })}
          >
            <option value="horizontal">Horizontal</option>
            <option value="vertical">Vertical</option>
          </select>
        </label>
      )}
      {info.options.includes('spokes') && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.transitionSpokes', { defaultValue: 'Spokes' })}
          </span>
          <select
            className={inputClass}
            value={tr.spokes}
            onChange={(e) => set({ spokes: Number(e.target.value) as SlideTransition['spokes'] })}
          >
            {[1, 2, 4, 8].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      )}
      {info.options.includes('contentScope') && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.transitionScope', { defaultValue: 'Animate' })}
          </span>
          <select
            className={inputClass}
            value={tr.contentScope}
            onChange={(e) =>
              set({ contentScope: e.target.value as SlideTransition['contentScope'] })
            }
          >
            <option value="slide">Whole slide</option>
            <option value="placeholders">Placeholders</option>
          </select>
        </label>
      )}
      {info.options.includes('throughBlack') && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={tr.throughBlack}
            onChange={(e) => set({ throughBlack: e.target.checked })}
          />
          {t('slide.transitionThroughBlack', { defaultValue: 'Through black' })}
        </label>
      )}

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={props.onPreview}
        >
          {t('slide.transitionPreview', { defaultValue: 'Preview' })}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          type="button"
          aria-pressed={props.painterArmed}
          data-highlight-active={props.painterArmed || undefined}
          className={`${buttonClass} ${props.painterArmed ? 'font-medium' : ''}`}
          onClick={(e) => props.onArmPainter(e.detail >= 2)}
        >
          {t('slide.transitionPainter', { defaultValue: 'Transition Painter' })}
        </Button>
      </div>
      {props.painterArmed && (
        <p className="text-xs text-muted-foreground">
          {t('slide.transitionPainterHint', {
            defaultValue: 'Click another slide thumbnail to paint this transition.',
          })}
        </p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={deck.transitionAutoPreview}
          onChange={(e) =>
            props.onReplaceDeck({ ...deck, transitionAutoPreview: e.target.checked })
          }
        />
        {t('slide.transitionAutoPreview', { defaultValue: 'Auto-preview on apply' })}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={deck.transitionReducedMotion}
          onChange={(e) =>
            props.onReplaceDeck({ ...deck, transitionReducedMotion: e.target.checked })
          }
        />
        {t('slide.transitionReducedMotion', {
          defaultValue: 'Reduced motion (heavy transitions fade)',
        })}
      </label>

      <h4 className="text-xs font-medium text-muted-foreground">
        {t('slide.transitionTiming', { defaultValue: 'Timing' })}
      </h4>
      <label htmlFor="slide-transition-duration" className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('slide.transitionDuration', { defaultValue: 'Duration' })}
        </span>
        <NumericInput
          id="slide-transition-duration"
          aria-label="Transition duration"
          value={Math.round((tr.durationMs / 1000) * 100) / 100}
          step={0.1}
          min={0}
          max={60}
          unit="s"
          onChange={(v) => set({ durationMs: Math.round(v * 1000) })}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('slide.transitionSound', { defaultValue: 'Sound' })}
        </span>
        <select
          className={inputClass}
          value={tr.sound}
          onChange={(e) => {
            if (e.target.value === 'custom') soundRef.current?.click();
            else set({ sound: e.target.value, soundDataUrl: '' });
          }}
        >
          {TRANSITION_SOUNDS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
          <option value="custom">
            {t('slide.transitionSoundFile', { defaultValue: 'Other sound…' })}
          </option>
        </select>
      </label>
      <input
        ref={soundRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) set({ sound: 'custom', soundDataUrl: await readAsDataUrl(file) });
          e.target.value = '';
        }}
      />
      {tr.sound !== 'none' && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={tr.soundLoop}
            onChange={(e) => set({ soundLoop: e.target.checked })}
          />
          {t('slide.transitionSoundLoop', { defaultValue: 'Loop until next sound' })}
        </label>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={tr.advanceOnClick}
          onChange={(e) => set({ advanceOnClick: e.target.checked })}
        />
        {t('slide.transitionAdvanceClick', { defaultValue: 'Advance on mouse click' })}
      </label>
      <label htmlFor="slide-transition-advance-after" className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('slide.transitionAdvanceAfter', { defaultValue: 'Advance after (0 = manual)' })}
        </span>
        <NumericInput
          id="slide-transition-advance-after"
          aria-label="Advance after"
          value={Math.round((tr.advanceAfterMs / 1000) * 100) / 100}
          step={0.5}
          min={0}
          unit="s"
          onChange={(v) => set({ advanceAfterMs: Math.round(v * 1000) })}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(applyTransitionToAll(deck, tr))}
        >
          {t('slide.transitionApplyAll', { defaultValue: 'Apply to all' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(applyTransitionToSection(deck, props.slideIndex, tr))}
        >
          {t('slide.transitionApplySection', { defaultValue: 'Apply to section' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => set(blankTransition())}
        >
          {t('slide.transitionRemove', { defaultValue: 'Remove transition' })}
        </Button>
      </div>
    </section>
  );
}
