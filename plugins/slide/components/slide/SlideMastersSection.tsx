import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { resizeDeck } from '@dockflow/plugin-slide/functions/resize-deck';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DESIGN_THEMES, SLIDE_SIZE_PRESETS } from '../../functions/slide-design';
import {
  applyLayoutDefToSlide,
  applyMaster,
  applyMasterBackgroundStyle,
  applyMasterTheme,
  createSlideFromLayoutDef,
  deleteLayout,
  deleteMaster,
  deleteUnusedMasters,
  duplicateLayout,
  duplicateMaster,
  ensureHandoutMaster,
  ensureMasters,
  ensureNotesMaster,
  insertLayout,
  insertMaster,
  insertPlaceholder,
  mastersSummary,
  movePlaceholder,
  PLACEHOLDER_TYPES,
  propagateMaster,
  removePlaceholder,
  renameLayout,
  renameMaster,
  setDefaultStyle,
  setLayoutGallery,
  setMasterPreserve,
  setPlaceholderPrompt,
  updateHandoutMaster,
  updateNotesMaster,
} from '../../functions/slide-masters';
import type {
  Slide,
  SlideDeck,
  SlidePlaceholderType,
  SlideShape,
} from '../../functions/slide-model';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-start text-sm hover:bg-accent disabled:opacity-50';

export interface SlideMastersSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  selected: SlideShape | null;
  onReplaceDeck: (deck: SlideDeck) => void;
  onJumpToSlide: (index: number) => void;
}

/** Layouts/Masters/Themes (slice 22, §12): master view in the inspector —
 * masters, layout thumbnails, placeholders, themes, handout/notes. */
export function SlideMastersSection(props: SlideMastersSectionProps) {
  const { t } = useTranslation();
  const deck = useMemo(
    () => ensureNotesMaster(ensureHandoutMaster(ensureMasters(props.deck))),
    [props.deck],
  );
  const [masterId, setMasterId] = useState('');
  const [layoutId, setLayoutId] = useState('');
  const [placeholderType, setPlaceholderType] = useState<SlidePlaceholderType>('content');
  const master = deck.masters.find((m) => m.id === masterId) ?? deck.masters[0];
  const layout = master
    ? (master.layouts.find((l) => l.id === layoutId) ??
      master.layouts.find((l) => l.id === props.slide.layoutId) ??
      master.layouts[0])
    : undefined;
  if (!master || !layout) return null;
  const summary = mastersSummary(deck);
  const apply = (next: SlideDeck) => props.onReplaceDeck(next);

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.masters')}</h3>
      <p className="text-xs text-muted-foreground">
        {summary.masters.length} {t('slide.mastersCount')} · {master.layouts.length}{' '}
        {t('slide.mastersLayouts')}
      </p>

      <label className="flex flex-col gap-1 text-sm">
        {t('slide.mastersMaster')}
        <ChoiceSelect
          className={inputClass}
          value={master.id}
          onValueChange={(e) => {
            setMasterId(e);
            setLayoutId('');
          }}
        >
          {deck.masters.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.theme.name}){m.preserve ? ' · preserved' : ''}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      <Input
        className={inputClass}
        aria-label={t('slide.mastersRenameMaster')}
        value={master.name}
        onChange={(e) => apply(renameMaster(deck, master.id, e.target.value))}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(insertMaster(deck))}
        >
          {t('slide.mastersInsertMaster')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(duplicateMaster(deck, master.id))}
        >
          {t('slide.mastersDuplicate')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={master.preserve || deck.masters.length <= 1}
          onClick={() => apply(deleteMaster(deck, master.id))}
        >
          {t('slide.mastersDelete')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(deleteUnusedMasters(deck))}
        >
          {t('slide.mastersDeleteUnused')}
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={master.preserve}
          onCheckedChange={(e) => apply(setMasterPreserve(deck, master.id, e))}
        />
        {t('slide.mastersPreserve')}
      </label>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(applyMaster(deck, master.id, [props.slide.id]))}
        >
          {t('slide.mastersApplySlide')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(applyMaster(deck, master.id, null))}
        >
          {t('slide.mastersApplyAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(propagateMaster(deck, master.id))}
        >
          {t('slide.mastersPropagate')}
        </Button>
      </div>

      <h4 className="text-sm font-medium">{t('slide.mastersLayouts')}</h4>
      <div className="grid grid-cols-3 gap-1">
        {master.layouts.map((l) => (
          <Button
            variant="secondary"
            size="sm"
            key={l.id}
            type="button"
            aria-pressed={l.id === layout.id}
            data-highlight-active={l.id === layout.id || undefined}
            className={buttonClass}
            aria-label={l.name}
            onClick={() => setLayoutId(l.id)}
          >
            <span className="relative block h-10 w-full rounded-sm border bg-background">
              {l.placeholders.map((p) => (
                <span
                  key={p.id}
                  className="absolute rounded-xs border border-muted-foreground/50 bg-muted/60"
                  style={{
                    left: `${(p.x / 13.333) * 100}%`,
                    top: `${(p.y / 7.5) * 100}%`,
                    width: `${Math.max(4, (p.w / 13.333) * 100)}%`,
                    height: `${Math.max(6, (p.h / 7.5) * 100)}%`,
                  }}
                />
              ))}
            </span>
            <span className="mt-1 block truncate text-xs">
              {l.name}
              {l.showInGallery ? '' : ' · hidden'}
            </span>
          </Button>
        ))}
      </div>
      <Input
        className={inputClass}
        aria-label={t('slide.mastersRenameLayout')}
        value={layout.name}
        onChange={(e) => apply(renameLayout(deck, master.id, layout.id, e.target.value))}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(insertLayout(deck, master.id))}
        >
          {t('slide.mastersInsertLayout')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(duplicateLayout(deck, master.id, layout.id))}
        >
          {t('slide.mastersDuplicateLayout')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={master.layouts.length <= 1}
          onClick={() => apply(deleteLayout(deck, master.id, layout.id))}
        >
          {t('slide.mastersDeleteLayout')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(applyLayoutDefToSlide(deck, props.slideIndex, master.id, layout.id))}
        >
          {t('slide.mastersApplyLayout')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const fresh = createSlideFromLayoutDef(deck, master.id, layout.id);
            const slides = [
              ...deck.slides.slice(0, props.slideIndex + 1),
              fresh,
              ...deck.slides.slice(props.slideIndex + 1),
            ];
            apply({ ...deck, slides });
            props.onJumpToSlide(props.slideIndex + 1);
          }}
        >
          {t('slide.mastersNewSlideLayout')}
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={layout.showInGallery}
          onCheckedChange={(e) => apply(setLayoutGallery(deck, master.id, layout.id, e))}
        />
        {t('slide.mastersShowGallery')}
      </label>

      <h4 className="text-sm font-medium">{t('slide.mastersPlaceholders')}</h4>
      <div className="flex gap-1">
        <ChoiceSelect
          className={inputClass}
          aria-label={t('slide.mastersPlaceholderType')}
          value={placeholderType}
          onValueChange={(e) => setPlaceholderType(e as SlidePlaceholderType)}
        >
          {PLACEHOLDER_TYPES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </ChoiceSelect>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => apply(insertPlaceholder(deck, master.id, layout.id, placeholderType))}
        >
          {t('slide.mastersInsertPlaceholder')}
        </Button>
      </div>
      {layout.placeholders.map((p) => (
        <div key={p.id} className="flex flex-col gap-1 rounded-md border p-2">
          <div className="flex items-center justify-between text-sm">
            <span>{p.type}</span>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => apply(removePlaceholder(deck, master.id, layout.id, p.id))}
            >
              {t('slide.mastersRemove')}
            </Button>
          </div>
          <Input
            className={inputClass}
            aria-label={t('slide.mastersPrompt')}
            value={p.prompt}
            onChange={(e) =>
              apply(setPlaceholderPrompt(deck, master.id, layout.id, p.id, e.target.value))
            }
          />
          <div className="grid grid-cols-4 gap-1">
            {(['x', 'y', 'w', 'h'] as const).map((key) => (
              <div key={key} className="flex flex-col text-xs">
                {key} (in)
                <NumericInput
                  className={inputClass}
                  step={0.1}
                  unit="in"
                  aria-label={`${key} (in)`}
                  value={p[key]}
                  onChange={(value) =>
                    apply(movePlaceholder(deck, master.id, layout.id, p.id, { [key]: value }))
                  }
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      <h4 className="text-sm font-medium">{t('slide.mastersTheme')}</h4>
      <ChoiceSelect
        className={inputClass}
        aria-label={t('slide.mastersTheme')}
        value={master.theme.name}
        onValueChange={(e) => {
          const theme = DESIGN_THEMES.find((candidate) => candidate.name === e);
          if (theme) apply(applyMasterTheme(deck, master.id, theme));
        }}
      >
        {[
          ...new Map([...DESIGN_THEMES, ...deck.customThemes].map((t) => [t.name, t])).values(),
        ].map((theme) => (
          <option key={theme.name} value={theme.name}>
            {theme.name}
          </option>
        ))}
      </ChoiceSelect>
      <div className="grid grid-cols-6 gap-1">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((style) => (
          <Button
            variant="outline"
            size="sm"
            key={style}
            type="button"
            className={buttonClass}
            aria-label={`${t('slide.mastersBackgroundStyle')} ${style}`}
            onClick={() => apply(applyMasterBackgroundStyle(deck, master.id, style))}
          >
            {style}
          </Button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        {t('slide.mastersSlideSize')}
        <ChoiceSelect
          className={inputClass}
          value=""
          onValueChange={(e) => {
            const preset = SLIDE_SIZE_PRESETS.find((p) => p.id === e);
            if (preset) apply(resizeDeck(deck, preset.widthIn, preset.heightIn, 'fit'));
          }}
        >
          <option value="">
            {deck.widthIn} × {deck.heightIn} in
          </option>
          {SLIDE_SIZE_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      {(
        [
          ['headingFontEa', 'Heading East Asian font'],
          ['bodyFontEa', 'Body East Asian font'],
          ['headingFontCs', 'Heading complex-script font'],
          ['bodyFontCs', 'Body complex-script font'],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex flex-col gap-1 text-sm">
          {label}
          <Input
            className={inputClass}
            value={master.theme[key]}
            onChange={(e) =>
              apply(applyMasterTheme(deck, master.id, { ...master.theme, [key]: e.target.value }))
            }
          />
        </label>
      ))}
      <div className="flex flex-wrap gap-1">
        {(['text', 'shape', 'line'] as const).map((kind) => (
          <Button
            variant="outline"
            size="sm"
            key={kind}
            type="button"
            className={buttonClass}
            disabled={!props.selected}
            onClick={() => {
              if (props.selected) apply(setDefaultStyle(deck, master.id, kind, props.selected));
            }}
          >
            {t('slide.mastersSetDefault')} {kind}
          </Button>
        ))}
      </div>

      <h4 className="text-sm font-medium">{t('slide.mastersHandout')}</h4>
      <label className="flex flex-col gap-1 text-sm">
        {t('slide.mastersSlidesPerPage')}
        <ChoiceSelect
          className={inputClass}
          value={deck.handoutMaster.slidesPerPage}
          onValueChange={(e) =>
            apply(
              updateHandoutMaster(deck, {
                slidesPerPage: Number(e) as 1 | 2 | 3 | 4 | 6 | 9,
              }),
            )
          }
        >
          {[1, 2, 3, 4, 6, 9].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      <p className="text-xs text-muted-foreground">
        {deck.handoutMaster.placeholders.map((p) => p.type).join(' · ')}
      </p>
      <h4 className="text-sm font-medium">{t('slide.mastersNotes')}</h4>
      <p className="text-xs text-muted-foreground">
        {deck.notesMaster.placeholders.map((p) => p.prompt).join(' · ')}
      </p>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() =>
          apply(
            updateNotesMaster(deck, {
              theme: master.theme,
              backgroundFill: master.backgroundFill,
            }),
          )
        }
      >
        {t('slide.mastersNotesTheme')}
      </Button>
    </section>
  );
}
