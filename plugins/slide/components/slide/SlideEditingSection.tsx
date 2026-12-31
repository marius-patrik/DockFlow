import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { selectAllShapeIds } from '@dockflow/lib/select-all-shape-ids';
import { selectObjectIds } from '@dockflow/lib/select-object-ids';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { findSlideText } from '@dockflow/plugin-slide/functions/find-slide-text';
import { replaceSlideMatches } from '@dockflow/plugin-slide/functions/replace-slide-matches';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type AutoCorrectOptions,
  DEFAULT_AUTOCORRECT,
  type SlideTextMatch,
} from '../../functions/slide-editing';
import type { Slide, SlideDeck } from '../../functions/slide-model';

export interface SlideEditingPrefs extends AutoCorrectOptions {
  spellcheck: boolean;
  autoFormat: boolean;
}

export const DEFAULT_EDITING_PREFS: SlideEditingPrefs = {
  ...DEFAULT_AUTOCORRECT,
  spellcheck: true,
  autoFormat: true,
};

export const PREFS_KEY = 'dockflow-slide-editing-prefs';

export function loadEditingPrefs(): SlideEditingPrefs {
  try {
    const raw = readScopedMirror(PREFS_KEY);
    if (raw) return { ...DEFAULT_EDITING_PREFS, ...JSON.parse(raw) };
  } catch {
    /* defaults */
  }
  return DEFAULT_EDITING_PREFS;
}

export function saveEditingPrefs(prefs: SlideEditingPrefs) {
  writeScopedMirror(PREFS_KEY, JSON.stringify(prefs));
}

export const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
export const buttonClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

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

export interface SlideEditingSectionProps {
  deck: SlideDeck;
  slide: Slide;
  prefs: SlideEditingPrefs;
  onPrefs: (prefs: SlideEditingPrefs) => void;
  findQuery: string;
  onFindQuery: (query: string) => void;
  onJumpToMatch: (match: SlideTextMatch) => void;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSelectShapes: (ids: string[]) => void;
  historyLabels: { past: string[]; future: string[] };
  onHistoryJump: (steps: number) => void;
  repeatLabel: string;
  onRepeat: () => void;
}

/** Home §2.6 Editing: find/replace, select, history, AutoCorrect. */
export function SlideEditingSection(props: SlideEditingSectionProps) {
  const { t } = useTranslation();
  const { deck, slide, prefs } = props;
  const [replace, setReplace] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [activeMatch, setActiveMatch] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newFrom, setNewFrom] = useState('');
  const [newTo, setNewTo] = useState('');
  const [replacementSubmitted, setReplacementSubmitted] = useState(false);
  const options = useMemo(() => ({ matchCase, wholeWord }), [matchCase, wholeWord]);
  const matches = useMemo(
    () => findSlideText(deck, props.findQuery, options),
    [deck, props.findQuery, options],
  );
  const setPref = (patch: Partial<SlideEditingPrefs>) => props.onPrefs({ ...prefs, ...patch });
  const replacementEntries = [
    {
      fieldId: 'slide-replacement-from',
      label: t('slide.replaceFrom', { defaultValue: 'Replace' }),
      value: newFrom,
    },
    {
      fieldId: 'slide-replacement-to',
      label: t('slide.replaceTo', { defaultValue: 'With' }),
      value: newTo,
    },
  ];
  const replacementErrors = replacementSubmitted
    ? validateRequiredText(replacementEntries, t('formFieldRequired'))
    : [];
  const newFromError = replacementErrors.find(
    (e) => e.fieldId === 'slide-replacement-from',
  )?.message;
  const newToError = replacementErrors.find((e) => e.fieldId === 'slide-replacement-to')?.message;
  const submitAddReplacement = () => {
    setReplacementSubmitted(true);
    const errors = validateRequiredText(replacementEntries, t('formFieldRequired'));
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setPref({
      replacements: { ...prefs.replacements, [newFrom.trim().toLowerCase()]: newTo },
    });
    setNewFrom('');
    setNewTo('');
    setReplacementSubmitted(false);
  };
  const jump = (index: number) => {
    if (matches.length === 0) return;
    const next = ((index % matches.length) + matches.length) % matches.length;
    const match = matches[next];
    if (!match) return;
    setActiveMatch(next);
    props.onJumpToMatch(match);
  };

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.editing', { defaultValue: 'Editing' })}</h3>
      <Input
        id="slide-find-input"
        className={inputClass}
        placeholder={t('slide.find', { defaultValue: 'Find (Ctrl+F)' })}
        value={props.findQuery}
        onChange={(e) => {
          props.onFindQuery(e.target.value);
          setActiveMatch(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') jump(activeMatch + (e.shiftKey ? -1 : 1));
        }}
      />
      <Input
        id="slide-replace-input"
        className={inputClass}
        placeholder={t('slide.replaceWith', { defaultValue: 'Replace with (Ctrl+H)' })}
        value={replace}
        onChange={(e) => setReplace(e.target.value)}
      />
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <Check
          label={t('slide.matchCase', { defaultValue: 'Match case' })}
          checked={matchCase}
          onChange={setMatchCase}
        />
        <Check
          label={t('slide.wholeWord', { defaultValue: 'Whole word' })}
          checked={wholeWord}
          onChange={setWholeWord}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={matches.length === 0}
          onClick={() => jump(activeMatch - 1)}
        >
          ↑
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={matches.length === 0}
          onClick={() => jump(activeMatch + 1)}
        >
          ↓
        </Button>
        <span className="text-xs text-muted-foreground">
          {props.findQuery
            ? matches.length > 0
              ? `${Math.min(activeMatch + 1, matches.length)} / ${matches.length}`
              : t('slide.noMatches', { defaultValue: 'No matches' })
            : ''}
        </span>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={matches.length === 0}
          onClick={() => {
            const match = matches[Math.min(activeMatch, matches.length - 1)];
            const result = replaceSlideMatches(deck, props.findQuery, replace, options, match);
            if (result.count > 0) props.onReplaceDeck(result.deck);
          }}
        >
          {t('slide.replace', { defaultValue: 'Replace' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={matches.length === 0}
          onClick={() => {
            const result = replaceSlideMatches(deck, props.findQuery, replace, options);
            if (result.count > 0) props.onReplaceDeck(result.deck);
          }}
        >
          {t('slide.replaceAll', { defaultValue: 'Replace all' })}
          {matches.length ? ` (${matches.length})` : ''}
        </Button>
      </div>
      {matches.length > 0 && (
        <div className="flex max-h-36 flex-col gap-0.5 overflow-y-auto">
          {withContentKeys(
            matches.slice(0, 50),
            (match) => `${match.slideId}-${match.shapeId}-${match.field}-${match.start}`,
          ).map(({ key, item: match }, i) => (
            <Button
              variant="secondary"
              size="sm"
              key={key}
              type="button"
              aria-current={i === activeMatch || undefined}
              data-highlight-active={i === activeMatch || undefined}
              className="rounded px-1.5 py-0.5 text-start text-xs"
              onClick={() => jump(i)}
            >
              <span className="text-muted-foreground">
                {match.slideIndex + 1}
                {match.field === 'notes'
                  ? ' · notes'
                  : match.field === 'table'
                    ? ' · table'
                    : ''}{' '}
              </span>
              {match.snippet}
            </Button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onSelectShapes(selectAllShapeIds(slide))}
        >
          {t('slide.selectAll', { defaultValue: 'Select All' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onSelectShapes(selectObjectIds(slide))}
        >
          {t('slide.selectObjects', { defaultValue: 'Select Objects' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={!props.repeatLabel}
          onClick={props.onRepeat}
        >
          {t('slide.repeat', { defaultValue: 'Repeat' })}
          {props.repeatLabel ? `: ${props.repeatLabel}` : ''} (F4)
        </Button>
      </div>

      <Button
        variant="outline"
        size="sm"
        type="button"
        className={`${buttonClass} text-start`}
        onClick={() => setHistoryOpen(!historyOpen)}
      >
        {t('slide.undoHistory', { defaultValue: 'Undo history' })} (
        {props.historyLabels.past.length}) {historyOpen ? '▾' : '▸'}
      </Button>
      {historyOpen && (
        <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto">
          {withContentKeys([...props.historyLabels.future].reverse(), (label) => label).map(
            ({ key, item: label }, i) => (
              <Button
                variant="plain"
                size="none"
                key={`future-${key}`}
                type="button"
                className="rounded px-1.5 py-0.5 text-start text-xs text-muted-foreground"
                onClick={() => props.onHistoryJump(props.historyLabels.future.length - i)}
              >
                ↷ {label}
              </Button>
            ),
          )}
          <div className="px-1.5 py-0.5 text-xs font-medium">
            ● {t('slide.currentState', { defaultValue: 'Current state' })}
          </div>
          {withContentKeys([...props.historyLabels.past].reverse(), (label) => label).map(
            ({ key, item: label }, i) => (
              <Button
                variant="plain"
                size="none"
                key={`past-${key}`}
                type="button"
                className="rounded px-1.5 py-0.5 text-start text-xs"
                onClick={() => props.onHistoryJump(-(i + 1))}
              >
                ↶ {label}
              </Button>
            ),
          )}
          {props.historyLabels.past.length === 0 && props.historyLabels.future.length === 0 && (
            <p className="px-1.5 text-xs text-muted-foreground">
              {t('slide.noHistory', { defaultValue: 'No edits yet' })}
            </p>
          )}
        </div>
      )}

      <h4 className="mt-1 font-medium">
        {t('slide.autoCorrect', { defaultValue: 'AutoCorrect' })}
      </h4>
      <div className="flex flex-col gap-1">
        <Check
          label={t('slide.spellcheck', { defaultValue: 'Check spelling as you type' })}
          checked={prefs.spellcheck}
          onChange={(v) => setPref({ spellcheck: v })}
        />
        <Check
          label={t('slide.capitaliseSentences', {
            defaultValue: 'Capitalise first letter of sentences',
          })}
          checked={prefs.capitaliseSentences}
          onChange={(v) => setPref({ capitaliseSentences: v })}
        />
        <Check
          label={t('slide.twoInitialCapitals', {
            defaultValue: 'Correct two initial capitals',
          })}
          checked={prefs.correctTwoInitialCapitals}
          onChange={(v) => setPref({ correctTwoInitialCapitals: v })}
        />
        <Check
          label={t('slide.capitaliseDays', { defaultValue: 'Capitalise names of days' })}
          checked={prefs.capitaliseDays}
          onChange={(v) => setPref({ capitaliseDays: v })}
        />
        <Check
          label={t('slide.replaceAsYouType', { defaultValue: 'Replace text as you type' })}
          checked={prefs.replaceAsYouType}
          onChange={(v) => setPref({ replaceAsYouType: v })}
        />
        <Check
          label={t('slide.smartQuotes', { defaultValue: 'Smart quotes' })}
          checked={prefs.smartQuotes}
          onChange={(v) => setPref({ smartQuotes: v })}
        />
        <Check
          label={t('slide.autoFormat', {
            defaultValue: 'AutoFormat as you type (bullets, fractions, ordinals)',
          })}
          checked={prefs.autoFormat}
          onChange={(v) => setPref({ autoFormat: v })}
        />
      </div>
      <FormErrorSummary errors={replacementErrors} />
      <div className="flex items-end gap-1">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="slide-replacement-from" className="text-xs">
            {t('slide.replaceFrom', { defaultValue: 'Replace' })}
            <RequiredMark />
          </label>
          <Input
            id="slide-replacement-from"
            className={inputClass}
            placeholder={t('slide.replaceFrom', { defaultValue: 'Replace' })}
            aria-required
            aria-invalid={newFromError ? true : undefined}
            aria-describedby={newFromError ? 'slide-replacement-from-error' : undefined}
            value={newFrom}
            onChange={(e) => setNewFrom(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitAddReplacement()}
          />
          {newFromError ? (
            <p id="slide-replacement-from-error" className="text-xs text-destructive">
              {newFromError}
            </p>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="slide-replacement-to" className="text-xs">
            {t('slide.replaceTo', { defaultValue: 'With' })}
            <RequiredMark />
          </label>
          <Input
            id="slide-replacement-to"
            className={inputClass}
            placeholder={t('slide.replaceTo', { defaultValue: 'With' })}
            aria-required
            aria-invalid={newToError ? true : undefined}
            aria-describedby={newToError ? 'slide-replacement-to-error' : undefined}
            value={newTo}
            onChange={(e) => setNewTo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitAddReplacement()}
          />
          {newToError ? (
            <p id="slide-replacement-to-error" className="text-xs text-destructive">
              {newToError}
            </p>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          aria-label={t('slide.addReplacement', { defaultValue: 'Add replacement' })}
          onClick={submitAddReplacement}
        >
          +
        </Button>
      </div>
      {Object.entries(prefs.replacements).length > 0 && (
        <div className="flex flex-col gap-0.5">
          {Object.entries(prefs.replacements).map(([from, to]) => (
            <div key={from} className="flex items-center justify-between text-xs">
              <span>
                {from} → {to}
              </span>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="px-1"
                aria-label={`Remove ${from}`}
                onClick={() => {
                  const replacements = { ...prefs.replacements };
                  delete replacements[from];
                  setPref({ replacements });
                }}
              >
                ×
              </Button>
            </div>
          ))}
        </div>
      )}
      <Input
        className={inputClass}
        placeholder={t('slide.exceptions', {
          defaultValue: 'Exceptions (comma-separated, never corrected)',
        })}
        aria-label={t('slide.exceptions', {
          defaultValue: 'Exceptions (comma-separated, never corrected)',
        })}
        value={prefs.exceptions.join(', ')}
        onChange={(e) =>
          setPref({
            exceptions: e.target.value
              .split(',')
              .map((w) => w.trim())
              .filter(Boolean),
          })
        }
      />
    </section>
  );
}
