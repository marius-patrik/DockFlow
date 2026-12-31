import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SLIDE_FONT_SIZE } from '../../functions/slide-font';
import {
  makeSlideShape,
  type Slide,
  type SlideDeck,
  type SlideReviewSettings,
} from '../../functions/slide-model';
import {
  accessibilityCheck,
  addAutoCorrect,
  addToDictionary,
  applyAutoCorrect,
  canEditReview,
  changeSpelling,
  checkSpelling,
  cleanDocument,
  compatibilityCheck,
  deleteReviewComment,
  deleteReviewInk,
  detectLanguage,
  editorCheck,
  endReview,
  fixReadingOrder,
  ignoreWord,
  inspectDocument,
  newReviewComment,
  nextComment,
  normalizeReviewSettings,
  REVIEW_LANGUAGES,
  resolveAllRevisions,
  resolveRevision,
  reviewStatistics,
  reviewTexts,
  setAltText,
  startCompare,
  thesaurusLookup,
  translateDeck,
  translateText,
} from '../../functions/slide-review';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-start text-sm hover:bg-accent disabled:opacity-50';

export interface SlideReviewSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  selectedText: string;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onJumpToSlide: (index: number) => void;
}

/** Review (slice 20, §10): proofing, accessibility, translate,
 * comments, compare, ink, restrict, Editor, inspect. */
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

export function SlideReviewSection(props: SlideReviewSectionProps) {
  const { t } = useTranslation();
  const { deck } = props;
  const s = normalizeReviewSettings(deck.reviewSettings);
  const [word, setWord] = useState('');
  const [replacement, setReplacement] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [author, setAuthor] = useState('Reviewer');
  const [compareJson, setCompareJson] = useState('');
  const [ignoredOnce, setIgnoredOnce] = useState<string[]>([]);
  const [wordSubmitted, setWordSubmitted] = useState(false);
  const [commentSubmitted, setCommentSubmitted] = useState(false);
  const [compareSubmitted, setCompareSubmitted] = useState(false);
  const [message, setMessage] = useState('');

  const spelling = useMemo(
    () => checkSpelling(deck).filter((i) => !ignoredOnce.includes(i.word.toLowerCase())),
    [deck, ignoredOnce],
  );
  const accessibility = useMemo(() => accessibilityCheck(deck), [deck]);
  const stats = useMemo(() => reviewStatistics(deck), [deck]);
  const editor = useMemo(() => editorCheck(deck), [deck]);
  const thesaurus = useMemo(() => (word.trim() ? thesaurusLookup(word) : null), [word]);
  const inspect = useMemo(() => inspectDocument(deck), [deck]);
  const compatibility = useMemo(() => compatibilityCheck(deck), [deck]);
  const detected = detectLanguage(
    reviewTexts(deck)
      .map((x) => x.text)
      .join(' '),
  );
  const editable = canEditReview(deck, author);
  const wordEntries = [
    { fieldId: 'slide-review-word', label: t('slide.reviewWord'), value: word },
    {
      fieldId: 'slide-review-replacement',
      label: t('slide.reviewReplacement'),
      value: replacement,
    },
  ];
  const wordErrors = wordSubmitted ? validateRequiredText(wordEntries, t('formFieldRequired')) : [];
  const wordError = wordErrors.find((e) => e.fieldId === 'slide-review-word')?.message;
  const replacementError = wordErrors.find(
    (e) => e.fieldId === 'slide-review-replacement',
  )?.message;
  const submitWordAction = (action: () => void) => {
    setWordSubmitted(true);
    const errors = validateRequiredText(wordEntries, t('formFieldRequired'));
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setWordSubmitted(false);
    action();
  };
  const commentErrors = commentSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'slide-review-comment',
            label: t('slide.reviewNewComment'),
            value: commentBody,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const commentError = commentErrors[0]?.message;
  const submitComment = () => {
    if (!editable) return;
    setCommentSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'slide-review-comment', label: t('slide.reviewNewComment'), value: commentBody }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    props.onReplaceDeck(newReviewComment(deck, props.slideIndex, author, commentBody));
    setCommentBody('');
    setCommentSubmitted(false);
  };
  const compareErrors = compareSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'slide-review-compare-json',
            label: t('slide.reviewCompareJson'),
            value: compareJson,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const compareError = compareErrors[0]?.message;

  const set = (patch: Partial<SlideReviewSettings>) =>
    props.onReplaceDeck({ ...deck, reviewSettings: normalizeReviewSettings({ ...s, ...patch }) });
  const check = (label: string, value: boolean, key: keyof SlideReviewSettings) => (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        checked={value}
        onCheckedChange={(e) => set({ [key]: e } as Partial<SlideReviewSettings>)}
      />
      {label}
    </label>
  );
  const langSelect = (label: string, value: string, onChange: (v: string) => void) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-xs text-muted-foreground">{label}</span>
      <ChoiceSelect className={inputClass} value={value} onValueChange={(e) => onChange(e)}>
        {REVIEW_LANGUAGES.map((lang) => (
          <option key={lang} value={lang}>
            {lang.toUpperCase()}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );

  const insertTranslation = () => {
    const source =
      props.selectedText.trim() || props.slide.shapes.find((sh) => sh.text.trim())?.text || '';
    if (!source) return;
    const translated = translateText(source, s.translateFrom, s.translateTo);
    props.onSlide({
      shapes: [
        ...props.slide.shapes,
        makeSlideShape({
          kind: 'text',
          text: translated,
          x: 1,
          y: 5.8,
          w: 10,
          h: 1,
          fontSize: SLIDE_FONT_SIZE.lead,
        }),
      ],
    });
    setMessage(translated);
  };

  const runCompare = () => {
    setCompareSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'slide-review-compare-json',
          label: t('slide.reviewCompareJson'),
          value: compareJson,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setCompareSubmitted(false);
    try {
      const other = JSON.parse(compareJson) as SlideDeck;
      if (!Array.isArray(other.slides)) throw new Error('slides');
      props.onReplaceDeck(startCompare(deck, other, author));
      setMessage(t('slide.reviewCompareStarted'));
    } catch {
      setMessage(t('slide.reviewCompareInvalid'));
    }
  };

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.review')}</h3>
      {message && <p className="text-xs text-muted-foreground">{message}</p>}

      <h4 className="font-medium">{t('slide.reviewSpelling')}</h4>
      {spelling.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('slide.reviewNoSpelling')}</p>
      ) : (
        keyedByOccurrence(spelling.slice(0, 8), (issue) => `${issue.word}-${issue.slideIndex}`).map(
          ({ item: issue, key }) => (
            <div key={key} className="flex flex-col gap-1 rounded-md border p-2">
              <span className="text-sm">
                {issue.word} <span className="text-muted-foreground">#{issue.slideIndex + 1}</span>
              </span>
              <div className="flex flex-wrap gap-1">
                {issue.suggestions.map((suggestion) => (
                  <Button
                    variant="outline"
                    size="sm"
                    key={suggestion}
                    type="button"
                    className={buttonClass}
                    onClick={() =>
                      props.onReplaceDeck(changeSpelling(deck, issue.word, suggestion, false))
                    }
                  >
                    {suggestion}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={buttonClass}
                  onClick={() => setIgnoredOnce([...ignoredOnce, issue.word.toLowerCase()])}
                >
                  {t('slide.reviewIgnoreOnce')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={buttonClass}
                  onClick={() => props.onReplaceDeck(ignoreWord(deck, issue.word, true))}
                >
                  {t('slide.reviewIgnoreAll')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={buttonClass}
                  onClick={() => props.onReplaceDeck(addToDictionary(deck, issue.word))}
                >
                  {t('slide.reviewAddDictionary')}
                </Button>
                {issue.suggestions[0] && (
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className={buttonClass}
                    onClick={() =>
                      props.onReplaceDeck(
                        changeSpelling(deck, issue.word, issue.suggestions[0] ?? issue.word, true),
                      )
                    }
                  >
                    {t('slide.reviewChangeAll')}
                  </Button>
                )}
              </div>
            </div>
          ),
        )
      )}
      <FormErrorSummary errors={wordErrors} />
      <label htmlFor="slide-review-word" className="text-xs">
        {t('slide.reviewWord')}
        <RequiredMark />
      </label>
      <Input
        id="slide-review-word"
        className={inputClass}
        placeholder={t('slide.reviewWord')}
        aria-required
        aria-invalid={wordError ? true : undefined}
        aria-describedby={wordError ? 'slide-review-word-error' : undefined}
        value={word}
        onChange={(e) => setWord(e.target.value)}
        onKeyDown={(e) =>
          e.key === 'Enter' &&
          submitWordAction(() => props.onReplaceDeck(changeSpelling(deck, word, replacement, true)))
        }
      />
      {wordError ? (
        <p id="slide-review-word-error" className="text-xs text-destructive">
          {wordError}
        </p>
      ) : null}
      <label htmlFor="slide-review-replacement" className="text-xs">
        {t('slide.reviewReplacement')}
        <RequiredMark />
      </label>
      <Input
        id="slide-review-replacement"
        className={inputClass}
        placeholder={t('slide.reviewReplacement')}
        aria-required
        aria-invalid={replacementError ? true : undefined}
        aria-describedby={replacementError ? 'slide-review-replacement-error' : undefined}
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
        onKeyDown={(e) =>
          e.key === 'Enter' &&
          submitWordAction(() => props.onReplaceDeck(changeSpelling(deck, word, replacement, true)))
        }
      />
      {replacementError ? (
        <p id="slide-review-replacement-error" className="text-xs text-destructive">
          {replacementError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            submitWordAction(() =>
              props.onReplaceDeck(changeSpelling(deck, word, replacement, true)),
            )
          }
        >
          {t('slide.reviewChangeAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            submitWordAction(() => props.onReplaceDeck(addAutoCorrect(deck, word, replacement)))
          }
        >
          {t('slide.reviewAutoCorrect')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(applyAutoCorrect(deck))}
        >
          {t('slide.reviewApplyAutoCorrect')}
        </Button>
      </div>

      <h4 className="font-medium">{t('slide.reviewThesaurus')}</h4>
      {thesaurus && (
        <div className="flex flex-col gap-1 text-sm">
          {thesaurus.definition && (
            <p className="text-xs text-muted-foreground">{thesaurus.definition}</p>
          )}
          <div className="flex flex-wrap gap-1">
            {thesaurus.synonyms.map((syn) => (
              <Button
                variant="outline"
                size="sm"
                key={syn}
                type="button"
                className={buttonClass}
                onClick={() => props.onReplaceDeck(changeSpelling(deck, word, syn, false))}
              >
                {syn}
              </Button>
            ))}
          </div>
          {thesaurus.antonyms.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t('slide.reviewAntonyms')}: {thesaurus.antonyms.join(', ')}
            </p>
          )}
          <a
            className="text-xs underline"
            href={thesaurus.webSearchUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t('slide.reviewSmartLookup')}
          </a>
        </div>
      )}

      <h4 className="font-medium">{t('slide.reviewStatistics')}</h4>
      <p className="text-xs text-muted-foreground">
        {stats.words} {t('slide.reviewWords')} · {stats.characters} {t('slide.reviewCharacters')} ·{' '}
        {stats.paragraphs} {t('slide.reviewParagraphs')} · {stats.slides} {t('slide.reviewSlides')}{' '}
        · {stats.notesWords} {t('slide.reviewNotesWords')}
      </p>

      <h4 className="font-medium">{t('slide.reviewAccessibility')}</h4>
      {check(
        t('slide.reviewKeepChecker'),
        s.keepAccessibilityCheckerRunning,
        'keepAccessibilityCheckerRunning',
      )}
      {accessibility.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('slide.reviewAccessible')}</p>
      ) : (
        keyedByOccurrence(
          accessibility.slice(0, 10),
          (issue) => `${issue.kind}-${issue.slideIndex}-${issue.shapeId ?? ''}-${issue.message}`,
        ).map(({ item: issue, key }) => (
          <div key={key} className="flex flex-col gap-1 rounded-md border p-2 text-sm">
            <span>
              {issue.level}: {issue.message}{' '}
              <span className="text-muted-foreground">#{issue.slideIndex + 1}</span>
            </span>
            <span className="text-xs text-muted-foreground">{issue.fix}</span>
            {issue.kind === 'missing-alt-text' && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={buttonClass}
                onClick={() =>
                  props.onReplaceDeck(
                    setAltText(deck, issue.slideIndex, issue.shapeId, issue.message),
                  )
                }
              >
                {t('slide.reviewAltText')}
              </Button>
            )}
            {issue.kind === 'reading-order' && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={buttonClass}
                onClick={() => props.onReplaceDeck(fixReadingOrder(deck, issue.slideIndex))}
              >
                {t('slide.reviewReadingOrder')}
              </Button>
            )}
          </div>
        ))
      )}

      <h4 className="font-medium">{t('slide.reviewTranslate')}</h4>
      <div className="grid grid-cols-2 gap-2">
        {langSelect(t('slide.reviewFrom'), s.translateFrom, (v) => set({ translateFrom: v }))}
        {langSelect(t('slide.reviewTo'), s.translateTo, (v) => set({ translateTo: v }))}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={insertTranslation}
        >
          {t('slide.reviewTranslateSelection')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(translateDeck(deck, s.translateFrom, s.translateTo))}
        >
          {t('slide.reviewTranslateDeck')}
        </Button>
      </div>

      <h4 className="font-medium">{t('slide.reviewLanguage')}</h4>
      {langSelect(t('slide.reviewProofingLanguage'), s.proofingLanguage, (v) =>
        set({ proofingLanguage: v }),
      )}
      {check(t('slide.reviewDetectLanguage'), s.detectLanguage, 'detectLanguage')}
      <p className="text-xs text-muted-foreground">
        {t('slide.reviewDetected')}: {detected.toUpperCase()}
      </p>

      <h4 className="font-medium">{t('slide.reviewComments')}</h4>
      {check(t('slide.reviewShowComments'), s.showComments, 'showComments')}
      <Input
        className={inputClass}
        placeholder={t('slide.reviewAuthor')}
        aria-label={t('slide.reviewAuthor')}
        value={author}
        onChange={(e) => setAuthor(e.target.value)}
      />
      <FormErrorSummary errors={commentErrors} />
      <label htmlFor="slide-review-comment" className="text-xs">
        {t('slide.reviewNewComment')}
        <RequiredMark />
      </label>
      <Input
        id="slide-review-comment"
        className={inputClass}
        placeholder={t('slide.reviewNewComment')}
        aria-required
        aria-invalid={commentError ? true : undefined}
        aria-describedby={commentError ? 'slide-review-comment-error' : undefined}
        value={commentBody}
        onChange={(e) => setCommentBody(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submitComment()}
      />
      {commentError ? (
        <p id="slide-review-comment-error" className="text-xs text-destructive">
          {commentError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={!editable}
          onClick={submitComment}
        >
          {t('slide.reviewNewComment')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const n = nextComment(deck, props.slideIndex, -1);
            if (n) props.onJumpToSlide(n.slideIndex);
          }}
        >
          {t('slide.reviewPreviousComment')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const n = nextComment(deck, props.slideIndex, 1);
            if (n) props.onJumpToSlide(n.slideIndex);
          }}
        >
          {t('slide.reviewNextComment')}
        </Button>
      </div>
      {s.showComments &&
        props.slide.comments.map((comment) => (
          <div
            key={comment.id}
            className="flex items-start justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <span>
              <strong>{comment.author}</strong>: {comment.body}
            </span>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() =>
                props.onReplaceDeck(deleteReviewComment(deck, props.slideIndex, comment.id))
              }
            >
              {t('slide.reviewDeleteComment')}
            </Button>
          </div>
        ))}

      <h4 className="font-medium">{t('slide.reviewCompare')}</h4>
      <FormErrorSummary errors={compareErrors} />
      <label htmlFor="slide-review-compare-json" className="text-xs">
        {t('slide.reviewCompareJson')}
        <RequiredMark />
      </label>
      <Textarea
        id="slide-review-compare-json"
        className={`${inputClass} min-h-16 font-mono text-xs`}
        placeholder={t('slide.reviewCompareJson')}
        aria-required
        aria-invalid={compareError ? true : undefined}
        aria-describedby={compareError ? 'slide-review-compare-json-error' : undefined}
        value={compareJson}
        onChange={(e) => setCompareJson(e.target.value)}
      />
      {compareError ? (
        <p id="slide-review-compare-json-error" className="text-xs text-destructive">
          {compareError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={runCompare}
        >
          {t('slide.reviewCompare')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(resolveAllRevisions(deck, true))}
        >
          {t('slide.reviewAcceptAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(resolveAllRevisions(deck, false))}
        >
          {t('slide.reviewRejectAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(endReview(deck))}
        >
          {t('slide.reviewEndReview')}
        </Button>
      </div>
      {deck.reviewRevisions
        .filter((r) => r.status === 'pending')
        .slice(0, 10)
        .map((revision) => (
          <div key={revision.id} className="flex flex-col gap-1 rounded-md border p-2 text-sm">
            <span>
              {revision.kind} #{revision.slideIndex + 1}: {revision.before} → {revision.after}
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={buttonClass}
                onClick={() => props.onReplaceDeck(resolveRevision(deck, revision.id, true))}
              >
                {t('slide.reviewAccept')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={buttonClass}
                onClick={() => props.onReplaceDeck(resolveRevision(deck, revision.id, false))}
              >
                {t('slide.reviewReject')}
              </Button>
            </div>
          </div>
        ))}

      <h4 className="font-medium">{t('slide.reviewInk')}</h4>
      {check(t('slide.reviewHideInk'), s.hideInk, 'hideInk')}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(deleteReviewInk(deck, props.slideIndex))}
        >
          {t('slide.reviewDeleteInk')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(deleteReviewInk(deck))}
        >
          {t('slide.reviewDeleteAllInk')}
        </Button>
      </div>

      <h4 className="font-medium">{t('slide.reviewRestrict')}</h4>
      {check(t('slide.reviewRestrict'), s.restrictEditing, 'restrictEditing')}
      <Input
        className={inputClass}
        placeholder={t('slide.reviewBlockedAuthors')}
        aria-label={t('slide.reviewBlockedAuthors')}
        value={s.blockedAuthors.join(', ')}
        onChange={(e) =>
          set({
            blockedAuthors: e.target.value
              .split(',')
              .map((a) => a.trim())
              .filter(Boolean),
          })
        }
      />
      {!editable && <p className="text-xs text-muted-foreground">{t('slide.reviewBlocked')}</p>}

      <h4 className="font-medium">{t('slide.reviewProofing')}</h4>
      {check(t('slide.reviewCheckSpelling'), s.checkSpelling, 'checkSpelling')}
      {check(t('slide.reviewCheckGrammar'), s.checkGrammar, 'checkGrammar')}
      {check(
        t('slide.reviewCheckContextual'),
        s.checkContextualSpelling,
        'checkContextualSpelling',
      )}
      {check(t('slide.reviewCheckRepeated'), s.checkRepeatedWords, 'checkRepeatedWords')}

      <h4 className="font-medium">{t('slide.reviewEditor')}</h4>
      {check(t('slide.reviewClarity'), s.editorClarity, 'editorClarity')}
      {check(t('slide.reviewConciseness'), s.editorConciseness, 'editorConciseness')}
      {check(t('slide.reviewFormality'), s.editorFormality, 'editorFormality')}
      <p className="text-xs text-muted-foreground">
        {Object.entries(editor.scores)
          .map(([k, v]) => `${k} ${v}`)
          .join(' · ')}
      </p>
      {keyedByOccurrence(
        editor.issues.slice(0, 8),
        (issue) => `${issue.kind}-${issue.slideIndex}-${issue.message}`,
      ).map(({ item: issue, key }) => (
        <p key={key} className="text-xs text-muted-foreground">
          {issue.kind} #{issue.slideIndex + 1}: {issue.message}
        </p>
      ))}

      <h4 className="font-medium">{t('slide.reviewInspect')}</h4>
      {compatibility.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          {warning}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        {inspect.comments} {t('slide.reviewComments')} · {inspect.notesSlides}{' '}
        {t('slide.reviewNotesWords')} · {inspect.hiddenSlides} {t('slide.reviewHiddenSlides')} ·{' '}
        {inspect.personalProperties} {t('slide.reviewPersonalProperties')}
      </p>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => props.onReplaceDeck(cleanDocument(deck))}
      >
        {t('slide.reviewCleanDocument')}
      </Button>
    </section>
  );
}
