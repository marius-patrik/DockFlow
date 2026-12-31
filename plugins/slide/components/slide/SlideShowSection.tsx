import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { clearTimings } from '@dockflow/plugin-slide/functions/clear-timings';
import { copyCustomShow } from '@dockflow/plugin-slide/functions/copy-custom-show';
import { createCustomShow } from '@dockflow/plugin-slide/functions/create-custom-show';
import { normalizeShowSettings } from '@dockflow/plugin-slide/functions/normalize-show-settings';
import { removeCustomShow } from '@dockflow/plugin-slide/functions/remove-custom-show';
import { showSequence } from '@dockflow/plugin-slide/functions/show-sequence';
import { showSummary } from '@dockflow/plugin-slide/functions/show-summary';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Slide, SlideDeck, SlideShowSettings } from '../../functions/slide-model';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface SlideShowSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onPresent: (fromBeginning: boolean) => void;
  onRehearse: () => void;
}

/** Slide Show (slice 18, §8): setup, custom shows, rehearse, toggles. */
export function SlideShowSection(props: SlideShowSectionProps) {
  const { t } = useTranslation();
  const { deck, slide } = props;
  const s = normalizeShowSettings(deck.showSettings);
  const [customName, setCustomName] = useState('');
  const set = (patch: Partial<SlideShowSettings>) =>
    props.onReplaceDeck({ ...deck, showSettings: normalizeShowSettings({ ...s, ...patch }) });
  const check = (label: string, value: boolean, patch: Partial<SlideShowSettings>) => (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        checked={value}
        onCheckedChange={(e) => {
          const key = Object.keys(patch)[0];
          if (key) set({ ...patch, [key]: e });
        }}
      />
      {label}
    </label>
  );

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.show', { defaultValue: 'Slide Show' })}</h3>
      <p className="text-xs text-muted-foreground">{showSummary(deck)}</p>
      <div className="grid grid-cols-2 gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onPresent(true)}
        >
          {t('slide.showFromBeginning', { defaultValue: 'From beginning (F5)' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onPresent(false)}
        >
          {t('slide.showFromCurrent', { defaultValue: 'From current (Shift+F5)' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={props.onRehearse}
        >
          {t('slide.rehearseTimings', { defaultValue: 'Rehearse timings' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          aria-pressed={slide.hidden}
          onClick={() => props.onSlide({ hidden: !slide.hidden })}
        >
          {slide.hidden
            ? t('slide.unhideSlide', { defaultValue: 'Unhide slide' })
            : t('slide.hideSlide', { defaultValue: 'Hide slide' })}
        </Button>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        {t('slide.showType', { defaultValue: 'Show type' })}
        <ChoiceSelect
          className={inputClass}
          value={s.type}
          onValueChange={(e) => set({ type: e as SlideShowSettings['type'] })}
        >
          <option value="speaker">Presented by speaker (full screen)</option>
          <option value="individual">Browsed by individual (window)</option>
          <option value="kiosk">Browsed at kiosk (loop, Esc only)</option>
        </ChoiceSelect>
      </label>
      {check(t('slide.showLoop', { defaultValue: 'Loop continuously until Esc' }), s.loop, {
        loop: s.loop,
      })}
      {check(
        t('slide.showNoNarration', { defaultValue: 'Show without narration' }),
        s.withoutNarration,
        { withoutNarration: s.withoutNarration },
      )}
      {check(
        t('slide.showNoAnimation', { defaultValue: 'Show without animation' }),
        s.withoutAnimation,
        { withoutAnimation: s.withoutAnimation },
      )}
      {check(
        t('slide.showNoHardware', { defaultValue: 'Disable hardware graphics acceleration' }),
        s.disableHardwareAcceleration,
        { disableHardwareAcceleration: s.disableHardwareAcceleration },
      )}
      <label className="flex flex-col gap-1 text-sm">
        {t('slide.showSlides', { defaultValue: 'Show slides' })}
        <ChoiceSelect
          className={inputClass}
          value={s.slidesMode}
          onValueChange={(e) => set({ slidesMode: e as SlideShowSettings['slidesMode'] })}
        >
          <option value="all">All</option>
          <option value="range">Range</option>
          <option value="custom">Custom show</option>
        </ChoiceSelect>
      </label>
      {s.slidesMode === 'range' && (
        <div className="grid grid-cols-2 gap-1">
          <NumericInput
            id="slide-show-range-from"
            aria-label="From"
            value={s.rangeFrom}
            min={1}
            max={deck.slides.length}
            step={1}
            onChange={(v) => set({ rangeFrom: v })}
          />
          <NumericInput
            id="slide-show-range-to"
            aria-label="To"
            value={s.rangeTo}
            min={1}
            max={deck.slides.length}
            step={1}
            onChange={(v) => set({ rangeTo: v })}
          />
        </div>
      )}
      {s.slidesMode === 'custom' && (
        <ChoiceSelect
          aria-label="Custom show"
          className={inputClass}
          value={s.customShowName}
          onValueChange={(e) => set({ customShowName: e })}
        >
          <option value="">—</option>
          {deck.customShows.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </ChoiceSelect>
      )}
      <label className="flex flex-col gap-1 text-sm">
        {t('slide.showAdvance', { defaultValue: 'Advance slides' })}
        <ChoiceSelect
          className={inputClass}
          value={s.advanceMode}
          onValueChange={(e) => set({ advanceMode: e as SlideShowSettings['advanceMode'] })}
        >
          <option value="manual">Manually</option>
          <option value="timings">Using timings if present</option>
        </ChoiceSelect>
      </label>
      {check(t('slide.presenterView', { defaultValue: 'Presenter view' }), s.presenterView, {
        presenterView: s.presenterView,
      })}
      <div className="grid grid-cols-2 gap-1">
        <ChoiceSelect
          className={inputClass}
          aria-label="Show on"
          value={s.showOnDisplay}
          onValueChange={(e) => set({ showOnDisplay: e })}
        >
          <option value="primary">Primary display</option>
          <option value="secondary">Secondary display</option>
        </ChoiceSelect>
        <ChoiceSelect
          className={inputClass}
          aria-label="Resolution"
          value={s.resolution}
          onValueChange={(e) => set({ resolution: e })}
        >
          {['auto', '1920x1080', '1280x720', '1024x768'].map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </ChoiceSelect>
      </div>
      {check(t('slide.playNarrations', { defaultValue: 'Play narrations' }), s.playNarrations, {
        playNarrations: s.playNarrations,
      })}
      {check(t('slide.useTimings', { defaultValue: 'Use timings' }), s.useTimings, {
        useTimings: s.useTimings,
      })}
      {check(
        t('slide.showMediaControls', { defaultValue: 'Show media controls' }),
        s.showMediaControls,
        { showMediaControls: s.showMediaControls },
      )}
      {check(t('slide.captions', { defaultValue: 'Captions / subtitles' }), s.captions, {
        captions: s.captions,
      })}
      {s.captions && (
        <div className="grid grid-cols-3 gap-1">
          <ChoiceSelect
            className={inputClass}
            aria-label="Caption language"
            value={s.captionLanguage}
            onValueChange={(e) => set({ captionLanguage: e })}
          >
            {['en', 'cs', 'sk'].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </ChoiceSelect>
          <ChoiceSelect
            className={inputClass}
            aria-label="Caption position"
            value={s.captionPosition}
            onValueChange={(e) =>
              set({ captionPosition: e as SlideShowSettings['captionPosition'] })
            }
          >
            {['bottom', 'top', 'below'].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </ChoiceSelect>
          <ChoiceSelect
            className={inputClass}
            aria-label="Caption size"
            value={s.captionFontSize}
            onValueChange={(e) =>
              set({ captionFontSize: e as SlideShowSettings['captionFontSize'] })
            }
          >
            {['small', 'medium', 'large'].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </ChoiceSelect>
        </div>
      )}
      <h4 className="text-sm font-medium">
        {t('slide.customShows', { defaultValue: 'Custom shows' })}
      </h4>
      {deck.customShows.map((c) => (
        <div key={c.name} className="flex items-center gap-1 text-sm">
          <span className="flex-1 truncate">
            {c.name} ({c.slideIds.length})
          </span>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => {
              set({ slidesMode: 'custom', customShowName: c.name });
              props.onPresent(true);
            }}
          >
            Show
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => props.onReplaceDeck(copyCustomShow(deck, c.name))}
          >
            Copy
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => props.onReplaceDeck(removeCustomShow(deck, c.name))}
          >
            Remove
          </Button>
        </div>
      ))}
      <div className="flex gap-1">
        <Input
          className={inputClass}
          value={customName}
          placeholder="New custom show name"
          aria-label="New custom show name"
          onChange={(e) => setCustomName(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const ids = showSequence(deck).flatMap((i) => {
              const slide = deck.slides[i];
              return slide ? [slide.id] : [];
            });
            props.onReplaceDeck(createCustomShow(deck, customName, ids));
            setCustomName('');
          }}
        >
          Create
        </Button>
      </div>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => props.onReplaceDeck(clearTimings(deck))}
      >
        {t('slide.clearTimings', { defaultValue: 'Clear timings on all slides' })}
      </Button>
    </section>
  );
}
