import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { FormErrorSummary, focusFormField } from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { DOCUMENT_INK_STROKE_WIDTH } from '@dockflow/lib/svg-preview-stroke-widths';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyMathAutoCorrect } from '../../functions/apply-math-auto-correct';
import type { AutoCorrectOptions } from '../../functions/autocorrect';
import { normalizeCharacterFormat } from '../../functions/character-format';
import { convertEquationFormat } from '../../functions/convert-equation-format';
import { equationNumberLabel } from '../../functions/equation-number-label';
import { equationToNormalText } from '../../functions/equation-to-normal-text';
import {
  EQUATION_STRUCTURES,
  MATH_SYMBOL_GALLERIES,
  NOTATION_PRESETS,
} from '../../functions/equations';
import { normalizeEquationGallery } from '../../functions/normalize-equation-gallery';
import { saveEquationToGallery } from '../../functions/save-equation-to-gallery';
import {
  assignSymbolAutoCorrect,
  EMOJI_CATEGORIES,
  EQUATION_GALLERY,
  equationPreview,
  type InkStroke,
  normalizeRecentSymbols,
  pushRecentSymbol,
  recognizeInkEquation,
  SPECIAL_CHARACTERS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
  searchEmoji,
  searchSymbols,
} from '../../functions/symbols';
import { HoverAnimatedIcon } from '../pdf/animated-icon';
import { SymbolsRequiredField } from './symbols-required-field';

/**
 * Transient Insert > Symbols bar (insert-bar pattern, no in-panel
 * toolbar): symbol dialog (font, subset, search, recently used,
 * AutoCorrect assignment), special characters, equation gallery +
 * linear editor + ink recognition, and the emoji picker.
 * Engine: packages/client/src/lib/document/symbols.ts; contract
 * .agents/requirements/document-symbols.md.
 */

export type DocumentSymbolsTab = 'symbols' | 'special' | 'equation' | 'emoji';

const SELECT_CLASS = 'h-7 rounded-md border border-border bg-background px-1 text-xs';
const LABEL_CLASS = 'flex flex-col gap-0.5 text-xs';
const RECENT_KEY = 'dockflow-document-recent-symbols';
const EQUATION_GALLERY_KEY = 'dockflow-document-equation-gallery';
const GRID_LIMIT = 400;

function loadRecent(): string[] {
  try {
    return normalizeRecentSymbols(JSON.parse(readScopedMirror(RECENT_KEY) ?? '[]'));
  } catch (error) {
    ignoreCaughtError(
      'read document recent symbols',
      error,
      'an unreadable recent-symbols list reads as empty',
    );
    return [];
  }
}

export function DocumentSymbolsBar({
  editor,
  initialTab,
  autoCorrectOptions,
  onAutoCorrectOptions,
  onClose,
}: {
  editor: Editor;
  initialTab: DocumentSymbolsTab;
  autoCorrectOptions: AutoCorrectOptions;
  onAutoCorrectOptions: (options: AutoCorrectOptions) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<DocumentSymbolsTab>(initialTab);
  const [fontId, setFontId] = useState('normal');
  const [subsetId, setSubsetId] = useState('');
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const [selected, setSelected] = useState<string>('');
  const [autoCorrectText, setAutoCorrectText] = useState('');
  const [message, setMessage] = useState('');
  const [assignSubmitted, setAssignSubmitted] = useState(false);
  const [equationSubmitted, setEquationSubmitted] = useState(false);
  const [equationSource, setEquationSource] = useState('');
  const [equationDisplay, setEquationDisplay] = useState(false);
  const [structureKind, setStructureKind] = useState('fraction');
  const [mathGalleryId, setMathGalleryId] = useState('basic-math');
  const [equationFormat, setEquationFormat] = useState<'professional' | 'linear'>('professional');
  const [justification, setJustification] = useState('center');
  const [numbering, setNumbering] = useState('right');
  const [userGallery, setUserGallery] = useState(() => {
    try {
      return normalizeEquationGallery(JSON.parse(readScopedMirror(EQUATION_GALLERY_KEY) ?? '[]'));
    } catch (error) {
      ignoreCaughtError(
        'read document equation gallery',
        error,
        'an unreadable equation gallery reads as empty',
      );
      return [];
    }
  });
  const [emojiQuery, setEmojiQuery] = useState('');
  const [emojiCategory, setEmojiCategory] = useState(EMOJI_CATEGORIES[0]?.id ?? '');
  const [inkStrokes, setInkStrokes] = useState<InkStroke[]>([]);
  const inkDrawing = useRef(false);

  const font = SYMBOL_FONTS.find((entry) => entry.id === fontId) ?? SYMBOL_FONTS[0];
  const subsets = SYMBOL_SUBSETS.filter(
    (subset) => !font?.subsets || font.subsets.includes(subset.id),
  );
  const symbols = useMemo(
    () => searchSymbols(query, omitUndefined({ font: fontId, subset: subsetId || undefined })),
    [query, fontId, subsetId],
  );
  const selectedEntry = symbols.find((entry) => entry.char === selected);
  const inkCandidates = useMemo(
    () => (inkStrokes.length ? recognizeInkEquation(inkStrokes) : []),
    [inkStrokes],
  );
  const emoji = useMemo(() => {
    if (emojiQuery.trim()) return searchEmoji(emojiQuery);
    const category = EMOJI_CATEGORIES.find((entry) => entry.id === emojiCategory);
    return (category?.emoji ?? []).map((entry) => ({ ...entry, category: category?.id ?? '' }));
  }, [emojiQuery, emojiCategory]);

  const assignErrors = assignSubmitted
    ? collectFormErrors([
        {
          fieldId: 'document-symbol-search',
          label: t('document.symSymbols', 'Symbols'),
          message: selected ? null : t('document.symPickFirst', 'Pick a symbol first.'),
        },
        {
          fieldId: 'document-symbol-autocorrect',
          label: t('document.symAutoCorrect', 'AutoCorrect:'),
          message: autoCorrectText.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const equationErrors = equationSubmitted
    ? collectFormErrors([
        {
          fieldId: 'document-equation-source',
          label: t('document.symEquationSource', 'New equation (Alt+=) — linear source'),
          message: equationSource.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];

  const remember = (char: string) => {
    const next = pushRecentSymbol(recent, char);
    setRecent(next);
    try {
      writeScopedMirror(RECENT_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable; recent stays session-local
    }
  };

  const insertText = (char: string, withFont = false) => {
    if (!char) return;
    const family =
      withFont && font && font.id !== 'normal' && font.id !== 'serif'
        ? font.family.split(',')[0]?.replace(/"/g, '').trim()
        : null;
    const chain = editor.chain().focus();
    if (family) {
      const current = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
      chain
        .insertContent({
          type: 'text',
          text: char,
          marks: [{ type: 'characterFormat', attrs: { ...current, fontFamily: family } }],
        })
        .run();
    } else {
      chain.insertContent(char).run();
    }
    remember(char);
    setSelected(char);
  };

  const assignAutoCorrect = () => {
    setAssignSubmitted(true);
    if (!selected || !autoCorrectText.trim()) {
      focusFormField(selected ? 'document-symbol-autocorrect' : 'document-symbol-search');
      return;
    }
    const result = assignSymbolAutoCorrect(autoCorrectOptions, autoCorrectText, selected);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    onAutoCorrectOptions(result.options);
    setMessage(
      t('document.symAutoCorrectAssigned', 'Typing {{sequence}} now inserts {{char}}.', {
        sequence: autoCorrectText.trim(),
        char: selected,
      }),
    );
    setAutoCorrectText('');
    setAssignSubmitted(false);
  };

  const requireEquationSource = () => {
    setEquationSubmitted(true);
    if (equationSource.trim()) return true;
    focusFormField('document-equation-source');
    return false;
  };

  const insertEquation = (source: string) => {
    const trimmed = applyMathAutoCorrect(source.trim());
    if (!trimmed) {
      setEquationSubmitted(true);
      focusFormField('document-equation-source');
      return;
    }
    setEquationSubmitted(false);
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'equation',
        attrs: { source: trimmed, display: equationDisplay },
      })
      .run();
  };

  const inkPoint = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    };
  };

  const tabs: Array<{ id: DocumentSymbolsTab; label: string }> = [
    { id: 'symbols', label: t('document.symSymbols', 'Symbols') },
    { id: 'special', label: t('document.symSpecial', 'Special characters') },
    { id: 'equation', label: t('document.symEquation', 'Equation') },
    { id: 'emoji', label: t('document.symEmoji', 'Emoji') },
  ];

  return (
    <div className="flex max-h-[55%] shrink-0 flex-col gap-2 overflow-y-auto border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex items-center gap-1">
        {tabs.map((entry) => (
          <Button
            key={entry.id}
            variant={tab === entry.id ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2 text-xs"
            aria-pressed={tab === entry.id}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
          </Button>
        ))}
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          className="size-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>

      {tab === 'symbols' ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className={LABEL_CLASS}>
              {t('document.symFont', 'Font')}
              <ChoiceSelect
                className={SELECT_CLASS}
                value={fontId}
                onValueChange={(event) => {
                  setFontId(event);
                  setSubsetId('');
                }}
              >
                {SYMBOL_FONTS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className={LABEL_CLASS}>
              {t('document.symSubset', 'Subset')}
              <ChoiceSelect
                className={SELECT_CLASS}
                value={subsetId}
                onValueChange={(event) => setSubsetId(event)}
              >
                <option value="">{t('document.symAllSubsets', 'All subsets')}</option>
                {subsets.map((subset) => (
                  <option key={subset.id} value={subset.id}>
                    {subset.label}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className={LABEL_CLASS} htmlFor="document-symbol-search">
              {t('document.symSearch', 'Search name or code')}
              <Input
                id="document-symbol-search"
                className="h-7 w-52 text-xs"
                value={query}
                placeholder={t('document.symSearchPlaceholder', 'copyright, U+00A9, arrow…')}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <span className="text-xs text-muted-foreground">
              {t('document.symCount', '{{count}} symbols', { count: symbols.length })}
            </span>
          </div>
          {recent.length ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-muted-foreground">
                {t('document.symRecent', 'Recently used')}
              </span>
              {recent.map((char) => (
                <Button
                  key={char}
                  variant="ghost"
                  size="sm"
                  className="size-7 p-0 text-base"
                  aria-label={char}
                  onClick={() => insertText(char, true)}
                >
                  {char}
                </Button>
              ))}
            </div>
          ) : null}
          <div
            className="grid max-h-44 grid-cols-[repeat(auto-fill,minmax(2rem,1fr))] gap-0.5 overflow-y-auto"
            style={{ fontFamily: font?.family }}
          >
            {symbols.slice(0, GRID_LIMIT).map((entry) => (
              <Button
                key={`${entry.subset}-${entry.code}`}
                variant={selected === entry.char ? 'secondary' : 'ghost'}
                size="sm"
                className="size-8 p-0 text-base"
                aria-label={`${entry.name} ${entry.code}`}
                onClick={() => setSelected(entry.char)}
                onDoubleClick={() => insertText(entry.char, true)}
              >
                {entry.char}
              </Button>
            ))}
          </div>
          {symbols.length > GRID_LIMIT ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'document.symGridLimit',
                'Showing the first {{limit}} — search or pick a subset to narrow down.',
                {
                  limit: GRID_LIMIT,
                },
              )}
            </p>
          ) : null}
          <div className="flex flex-wrap items-end gap-2">
            <span className="min-w-40 text-xs">
              {selected
                ? `${selected}  ${selectedEntry?.name ?? ''}  ${selectedEntry?.code ?? ''}`
                : t('document.symPick', 'Pick a symbol, then Insert (or double-click).')}
            </span>
            <Button
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => {
                if (!selected) {
                  setAssignSubmitted(true);
                  focusFormField('document-symbol-search');
                  return;
                }
                insertText(selected, true);
              }}
            >
              {t('document.symInsert', 'Insert')}
            </Button>
            <SymbolsRequiredField
              id="document-symbol-autocorrect"
              label={t('document.symAutoCorrect', 'AutoCorrect:')}
              value={autoCorrectText}
              placeholder="(c)"
              errors={assignErrors}
              className="h-7 w-36 text-xs"
              onChange={setAutoCorrectText}
              onEnter={assignAutoCorrect}
            />
            <Button
              variant="secondary"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={assignAutoCorrect}
            >
              {t('document.symAssign', 'Assign')}
            </Button>
            {message ? <span className="text-xs text-muted-foreground">{message}</span> : null}
          </div>
          <FormErrorSummary errors={assignErrors} />
        </>
      ) : null}

      {tab === 'special' ? (
        <div className="grid max-h-56 grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-1 overflow-y-auto">
          {SPECIAL_CHARACTERS.map((entry) => (
            <Button
              key={entry.name}
              variant="ghost"
              size="sm"
              className="h-8 justify-start gap-2 px-2 text-xs"
              onClick={() => insertText(entry.char)}
            >
              <span className="w-6 text-center text-base">
                {entry.char.trim() ? entry.char : '␣'}
              </span>
              <span className="flex-1 text-start">{entry.name}</span>
              <span className="text-muted-foreground">{entry.autoCorrect ?? entry.shortcut}</span>
            </Button>
          ))}
        </div>
      ) : null}

      {tab === 'equation' ? (
        <>
          <div className="flex flex-wrap gap-1">
            {EQUATION_GALLERY.map((preset) => (
              <Button
                key={preset.id}
                variant="secondary"
                size="sm"
                className="h-7 px-2 text-xs"
                aria-label={preset.label}
                onClick={() => {
                  setEquationSource(preset.source);
                  insertEquation(preset.source);
                }}
              >
                {equationPreview(preset.source)}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <ChoiceSelect
              aria-label={t('document.eqStructures', 'Structures')}
              className={SELECT_CLASS}
              value={structureKind}
              onValueChange={(e) => setStructureKind(e)}
            >
              {[...new Set(EQUATION_STRUCTURES.map((entry) => entry.kind))].map((kind) => (
                <option key={kind} value={kind}>
                  {kind}
                </option>
              ))}
            </ChoiceSelect>
            {EQUATION_STRUCTURES.filter((entry) => entry.kind === structureKind).map((entry) => (
              <Button
                key={entry.id}
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                aria-label={entry.label}
                onClick={() => setEquationSource((src) => src + entry.template)}
              >
                {entry.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <ChoiceSelect
              aria-label={t('document.eqSymbolGallery', 'Math symbols')}
              className={SELECT_CLASS}
              value={mathGalleryId}
              onValueChange={(e) => setMathGalleryId(e)}
            >
              {MATH_SYMBOL_GALLERIES.map((gallery) => (
                <option key={gallery.id} value={gallery.id}>
                  {gallery.label}
                </option>
              ))}
            </ChoiceSelect>
            {(MATH_SYMBOL_GALLERIES.find((g) => g.id === mathGalleryId)?.symbols ?? []).map(
              (entry) => (
                <Button
                  key={entry.command + entry.char}
                  variant="ghost"
                  size="sm"
                  className="h-7 px-1 text-sm"
                  aria-label={entry.name}
                  onClick={() => setEquationSource((src) => src + entry.command)}
                >
                  {entry.char}
                </Button>
              ),
            )}
            {NOTATION_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setEquationSource(preset.source)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1">
              {t('document.eqFormat', 'Format')}
              <ChoiceSelect
                className={SELECT_CLASS}
                value={equationFormat}
                onValueChange={(e) => setEquationFormat(e as 'professional' | 'linear')}
              >
                <option value="professional">{t('document.eqProfessional', 'Professional')}</option>
                <option value="linear">{t('document.eqLinear', 'Linear')}</option>
              </ChoiceSelect>
            </label>
            <label className="flex items-center gap-1">
              {t('document.eqJustification', 'Justification')}
              <ChoiceSelect
                className={SELECT_CLASS}
                value={justification}
                onValueChange={(e) => setJustification(e)}
              >
                <option value="left">{t('document.hfLeft', 'Left')}</option>
                <option value="center">{t('document.hfCenter', 'Centre')}</option>
                <option value="right">{t('document.hfRight', 'Right')}</option>
                <option value="centered-group">
                  {t('document.eqCenteredGroup', 'Centered as group')}
                </option>
              </ChoiceSelect>
            </label>
            <label className="flex items-center gap-1">
              {t('document.eqNumbering', 'Numbering')}
              <ChoiceSelect
                className={SELECT_CLASS}
                value={numbering}
                onValueChange={(e) => setNumbering(e)}
              >
                <option value="right">{t('document.hfRight', 'Right')}</option>
                <option value="left">{t('document.hfLeft', 'Left')}</option>
                <option value="none">{t('document.eqNone', 'None')}</option>
              </ChoiceSelect>
            </label>
            <span
              className={
                justification === 'left'
                  ? 'text-left'
                  : justification === 'right'
                    ? 'text-right'
                    : 'text-center'
              }
            >
              {numbering === 'left' ? `${equationNumberLabel(0, { position: 'left' })} ` : ''}
              {equationSource ? convertEquationFormat(equationSource, equationFormat) : ''}
              {numbering === 'right' ? ` ${equationNumberLabel(0)}` : ''}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => {
                if (!requireEquationSource()) return;
                const next = saveEquationToGallery(userGallery, '', equationSource);
                setUserGallery(next);
                try {
                  writeScopedMirror(EQUATION_GALLERY_KEY, JSON.stringify(next));
                } catch {
                  /* storage unavailable */
                }
              }}
            >
              {t('document.eqSaveToGallery', 'Save to gallery')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => {
                if (!requireEquationSource()) return;
                editor.chain().focus().insertContent(equationToNormalText(equationSource)).run();
              }}
            >
              {t('document.eqToNormalText', 'Convert to normal text')}
            </Button>
            {userGallery.map((preset) => (
              <Button
                key={preset.id}
                variant="secondary"
                size="sm"
                className="h-7 px-2 text-xs"
                aria-label={preset.label}
                onClick={() => insertEquation(preset.source)}
              >
                {equationPreview(preset.source)}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1">
              <SymbolsRequiredField
                id="document-equation-source"
                label={t('document.symEquationSource', 'New equation (Alt+=) — linear source')}
                value={equationSource}
                placeholder="\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"
                errors={equationErrors}
                onChange={setEquationSource}
                onEnter={() => insertEquation(equationSource)}
              />
            </div>
            <span className="min-w-24 text-base italic">
              {equationSource ? equationPreview(equationSource) : ''}
            </span>
            <label className="flex items-center gap-1 text-xs">
              <Checkbox
                checked={equationDisplay}
                onCheckedChange={(event) => setEquationDisplay(event)}
              />
              {t('document.symDisplayEquation', 'Display equation')}
            </label>
            <Button
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => insertEquation(equationSource)}
            >
              {t('document.symInsert', 'Insert')}
            </Button>
          </div>
          <FormErrorSummary errors={equationErrors} />
          <div className="flex flex-wrap items-start gap-2">
            <div>
              <p className="mb-1 text-xs text-muted-foreground">
                {t('document.symInk', 'Ink equation — draw a symbol')}
              </p>
              <svg
                className="h-28 w-56 touch-none rounded-md border border-border bg-background"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                role="img"
                aria-label={t('document.symInk', 'Ink equation — draw a symbol')}
                onPointerDown={(event) => {
                  inkDrawing.current = true;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setInkStrokes((strokes) => [...strokes, [inkPoint(event)]]);
                }}
                onPointerMove={(event) => {
                  if (!inkDrawing.current) return;
                  const point = inkPoint(event);
                  setInkStrokes((strokes) =>
                    strokes.map((stroke, index) =>
                      index === strokes.length - 1 ? [...stroke, point] : stroke,
                    ),
                  );
                }}
                onPointerUp={() => {
                  inkDrawing.current = false;
                }}
              >
                {inkStrokes.map((stroke) => (
                  <polyline
                    key={stroke.map((point) => `${point.x},${point.y}`).join(' ')}
                    points={stroke.map((point) => `${point.x},${point.y}`).join(' ')}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={DOCUMENT_INK_STROKE_WIDTH}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap gap-1">
                {inkCandidates.map((candidate) => (
                  <Button
                    key={candidate.symbol}
                    variant="secondary"
                    size="sm"
                    className="h-8 px-2 text-base"
                    aria-label={`${candidate.symbol} ${Math.round(candidate.score * 100)}%`}
                    onClick={() => {
                      setEquationSource((source) => source + candidate.symbol);
                      setInkStrokes([]);
                    }}
                  >
                    {candidate.symbol}
                    <span className="ms-1 text-xs text-muted-foreground">
                      {Math.round(candidate.score * 100)}%
                    </span>
                  </Button>
                ))}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 self-start px-2 text-xs"
                disabled={!inkStrokes.length}
                onClick={() => setInkStrokes([])}
              >
                {t('document.symClearInk', 'Clear ink')}
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {tab === 'emoji' ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className={LABEL_CLASS}>
              {t('document.symEmojiCategory', 'Category')}
              <ChoiceSelect
                className={SELECT_CLASS}
                value={emojiCategory}
                onValueChange={(event) => setEmojiCategory(event)}
              >
                {EMOJI_CATEGORIES.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className={LABEL_CLASS} htmlFor="document-emoji-search">
              {t('document.symSearch', 'Search name or code')}
              <Input
                id="document-emoji-search"
                className="h-7 w-52 text-xs"
                value={emojiQuery}
                placeholder={t('document.symEmojiSearchPlaceholder', 'heart, rocket…')}
                onChange={(event) => setEmojiQuery(event.target.value)}
              />
            </label>
          </div>
          <div className="grid max-h-44 grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-0.5 overflow-y-auto">
            {emoji.map((entry) => (
              <Button
                key={`${entry.category}-${entry.char}-${entry.name}`}
                variant="ghost"
                size="sm"
                className="size-9 p-0 text-lg"
                aria-label={entry.name}
                onClick={() => insertText(entry.char)}
              >
                {entry.char}
              </Button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
