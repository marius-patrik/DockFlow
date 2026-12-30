import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { addComment } from '@/lib/add-comment';
import { applyWordArt } from '@/lib/apply-word-art';
import { charCodeOf } from '@/lib/char-code-of';
import { commentCounts } from '@/lib/comment-counts';
import { commentExcerpt } from '@/lib/comment-excerpt';
import { deleteComment } from '@/lib/delete-comment';
import { linearToProfessional } from '@/lib/linear-to-professional';
import { makeEquationShape } from '@/lib/make-equation-shape';
import { makeFieldShape } from '@/lib/make-field-shape';
import { makeOleShape } from '@/lib/make-ole-shape';
import { makeTextBox } from '@/lib/make-text-box';
import { makeWordArtShape } from '@/lib/make-word-art-shape';
import { oleVerdict } from '@/lib/ole-verdict';
import { omitUndefined } from '@/lib/omit-undefined';
import { pushRecentSymbol } from '@/lib/push-recent-symbol';
import { renderField } from '@/lib/render-field';
import { replyToComment } from '@/lib/reply-to-comment';
import { resolveHeaderFooter } from '@/lib/resolve-header-footer';
import { searchEmoji } from '@/lib/search-emoji';
import { setCommentResolved } from '@/lib/set-comment-resolved';
import {
  DATE_FORMATS,
  EQUATION_GALLERY,
  EQUATION_STRUCTURES,
  OLE_PROGRAMS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
  WORDART_STYLES,
} from '@/lib/slide-comments-text';
import type { Slide, SlideDeck, SlideShape } from '@/lib/slide-model';
import { symbolFromCode } from '@/lib/symbol-from-code';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface SlideCommentsTextSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  selected: SlideShape | null;
  onInsertShape: (shape: SlideShape) => void;
  onShape: (id: string, patch: Partial<SlideShape>) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onDeck: (patch: Partial<SlideDeck>) => void;
}

/** Comments + Text (slice 13, §3.4/§3.5). */
export function SlideCommentsTextSection(props: SlideCommentsTextSectionProps) {
  const { t } = useTranslation();
  const { deck, slide, selected } = props;
  const [author, setAuthor] = useState('');
  const [body, setBody] = useState('');
  const [replyBody, setReplyBody] = useState<Record<string, string>>({});
  const [dateFormat, setDateFormat] = useState('dmy');
  const [dateLanguage, setDateLanguage] = useState('en');
  const [dateCalendar, setDateCalendar] = useState<SlideShape['fieldCalendar']>('gregory');
  const [dateAuto, setDateAuto] = useState(true);
  const [equation, setEquation] = useState('x = (-b ± √(b^2-4ac))/2a');
  const [oleProgram, setOleProgram] = useState(OLE_PROGRAMS[0] ?? '');
  const [oleSource, setOleSource] = useState('');
  const [oleIcon, setOleIcon] = useState(false);
  const [symbolSubset, setSymbolSubset] = useState(SYMBOL_SUBSETS[2]?.id ?? 'math');
  const [symbolFont, setSymbolFont] = useState(SYMBOL_FONTS[0] ?? '');
  const [symbolCode, setSymbolCode] = useState('');
  const [recents, setRecents] = useState<string[]>([]);
  const [emojiQuery, setEmojiQuery] = useState('');
  const counts = commentCounts(deck);
  const hf = deck.headerFooter;
  const resolved = resolveHeaderFooter(deck, props.slideIndex);
  const subset = SYMBOL_SUBSETS.find((s) => s.id === symbolSubset);

  const insertChar = (char: string) => {
    if (!char) return;
    setRecents((r) => pushRecentSymbol(r, char));
    if (selected?.kind === 'text') props.onShape(selected.id, { text: selected.text + char });
    else props.onInsertShape({ ...makeTextBox(false, deck), text: char, w: 1, h: 0.8 });
  };

  const post = (anchor: 'slide' | 'shape' | 'textRange') => {
    const next = addComment(
      slide,
      omitUndefined({
        anchor,
        shapeId: selected?.id,
        rangeStart: 0,
        rangeEnd: selected ? Math.min(selected.text.length, 40) : 0,
        author: author || t('slide.commentAuthorDefault', { defaultValue: 'You' }),
        body,
      }),
    );
    if (next !== slide) {
      props.onSlide({ comments: next.comments });
      setBody('');
    }
  };

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">
        {t('slide.commentsText', { defaultValue: 'Comments & Text' })}
      </h3>

      <h4 className="mt-1 font-medium">
        {t('slide.comments', { defaultValue: 'Comments' })} ({counts.open}/{counts.total})
      </h4>
      <input
        className={inputClass}
        placeholder={t('slide.commentAuthor', { defaultValue: 'Your name' })}
        aria-label={t('slide.commentAuthor', { defaultValue: 'Your name' })}
        value={author}
        onChange={(e) => setAuthor(e.target.value)}
      />
      <textarea
        className={inputClass}
        placeholder={t('slide.commentBody', { defaultValue: 'Write a comment…' })}
        aria-label={t('slide.commentBody', { defaultValue: 'Write a comment…' })}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => post('slide')}
        >
          {t('slide.commentOnSlide', { defaultValue: 'Comment on slide' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={!selected}
          onClick={() => post('shape')}
        >
          {t('slide.commentOnObject', { defaultValue: 'Comment on object' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={!selected}
          onClick={() => post('textRange')}
        >
          {t('slide.commentOnText', { defaultValue: 'Comment on text' })}
        </Button>
      </div>
      {slide.comments.map((comment) => (
        <div key={comment.id} className="rounded-md border p-2">
          <div className="text-xs text-muted-foreground">
            {comment.author} · {comment.anchor}
            {commentExcerpt(slide, comment) ? ` · “${commentExcerpt(slide, comment)}”` : ''}
            {comment.resolved ? ` · ${t('slide.resolved', { defaultValue: 'Resolved' })}` : ''}
          </div>
          <p>{comment.body}</p>
          {comment.replies.map((reply) => (
            <p key={reply.id} className="ms-3 text-sm">
              <span className="text-muted-foreground">{reply.author}: </span>
              {reply.body}
            </p>
          ))}
          <div className="mt-1 flex gap-1">
            <input
              className={inputClass}
              placeholder={t('slide.reply', { defaultValue: 'Reply…' })}
              aria-label={t('slide.reply', { defaultValue: 'Reply…' })}
              value={replyBody[comment.id] ?? ''}
              onChange={(e) => setReplyBody({ ...replyBody, [comment.id]: e.target.value })}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => {
                const next = replyToComment(
                  slide,
                  comment.id,
                  author || 'You',
                  replyBody[comment.id] ?? '',
                );
                props.onSlide({ comments: next.comments });
                setReplyBody({ ...replyBody, [comment.id]: '' });
              }}
            >
              {t('slide.reply', { defaultValue: 'Reply' })}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() =>
                props.onSlide({
                  comments: setCommentResolved(slide, comment.id, !comment.resolved).comments,
                })
              }
            >
              {comment.resolved
                ? t('slide.reopen', { defaultValue: 'Reopen' })
                : t('slide.resolve', { defaultValue: 'Resolve' })}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => props.onSlide({ comments: deleteComment(slide, comment.id).comments })}
            >
              {t('slide.delete', { defaultValue: 'Delete comment' })}
            </Button>
          </div>
        </div>
      ))}

      <h4 className="mt-1 font-medium">{t('slide.textBox', { defaultValue: 'Text Box' })}</h4>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makeTextBox(false, deck))}
        >
          {t('slide.textBoxHorizontal', { defaultValue: 'Horizontal text box' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makeTextBox(true, deck))}
        >
          {t('slide.textBoxVertical', { defaultValue: 'Vertical text box' })}
        </Button>
      </div>

      <h4 className="mt-1 font-medium">
        {t('slide.headerFooter', { defaultValue: 'Header & Footer' })}
      </h4>
      {(
        [
          ['slideDateTime', 'Date and time'],
          ['slideFooter', 'Footer'],
          ['slideNumber', 'Slide number'],
          ['dontShowOnTitle', "Don't show on title slide"],
          ['notesHeader', 'Notes/handouts header'],
          ['notesDateTime', 'Notes/handouts date'],
          ['notesFooter', 'Notes/handouts footer'],
          ['notesPageNumber', 'Notes/handouts page number'],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={hf[key]}
            onChange={(e) => props.onDeck({ headerFooter: { ...hf, [key]: e.target.checked } })}
          />
          {label}
        </label>
      ))}
      <input
        className={inputClass}
        placeholder={t('slide.footerText', { defaultValue: 'Footer text' })}
        aria-label={t('slide.footerText', { defaultValue: 'Footer text' })}
        value={hf.slideFooterText}
        onChange={(e) => props.onDeck({ headerFooter: { ...hf, slideFooterText: e.target.value } })}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={hf.slideDateAutoUpdate}
          onChange={(e) =>
            props.onDeck({ headerFooter: { ...hf, slideDateAutoUpdate: e.target.checked } })
          }
        />
        {t('slide.autoUpdate', { defaultValue: 'Update automatically' })}
      </label>
      {!hf.slideDateAutoUpdate && (
        <input
          className={inputClass}
          placeholder={t('slide.fixedDate', { defaultValue: 'Fixed date text' })}
          aria-label={t('slide.fixedDate', { defaultValue: 'Fixed date text' })}
          value={hf.slideDateFixedText}
          onChange={(e) =>
            props.onDeck({ headerFooter: { ...hf, slideDateFixedText: e.target.value } })
          }
        />
      )}
      <p className="text-xs text-muted-foreground">
        {[resolved.dateText, resolved.footerText, resolved.slideNumberText]
          .filter(Boolean)
          .join(' · ') || t('slide.nothingShown', { defaultValue: 'Nothing shown on this slide.' })}
      </p>

      <h4 className="mt-1 font-medium">{t('slide.wordArt', { defaultValue: 'WordArt' })}</h4>
      <div className="flex flex-wrap gap-1">
        {WORDART_STYLES.map((style) => (
          <Button
            variant="outline"
            size="sm"
            key={style.id}
            type="button"
            className={buttonClass}
            onClick={() =>
              selected?.kind === 'text'
                ? props.onShape(selected.id, applyWordArt(selected, style.id))
                : props.onInsertShape(makeWordArtShape(style.id, deck))
            }
          >
            {style.label}
          </Button>
        ))}
      </div>

      <h4 className="mt-1 font-medium">
        {t('slide.dateTime', { defaultValue: 'Date & Time / Slide Number' })}
      </h4>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label={t('a11y.dateFormat')}
          className={inputClass}
          value={dateFormat}
          onChange={(e) => setDateFormat(e.target.value)}
        >
          {DATE_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Date language"
          className={inputClass}
          value={dateLanguage}
          onChange={(e) => setDateLanguage(e.target.value)}
        >
          <option value="en">English</option>
          <option value="cs">Čeština</option>
          <option value="sk">Slovenčina</option>
        </select>
        <select
          aria-label="Calendar"
          className={inputClass}
          value={dateCalendar}
          onChange={(e) => setDateCalendar(e.target.value as SlideShape['fieldCalendar'])}
        >
          <option value="gregory">Gregorian</option>
          <option value="buddhist">Buddhist</option>
          <option value="islamic">Hijri</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={dateAuto}
            onChange={(e) => setDateAuto(e.target.checked)}
          />
          {t('slide.autoUpdate', { defaultValue: 'Update automatically' })}
        </label>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            props.onInsertShape(
              makeFieldShape('dateTime', deck, {
                format: dateFormat,
                language: dateLanguage,
                calendar: dateCalendar,
                autoUpdate: dateAuto,
              }),
            )
          }
        >
          {t('slide.insertDateTime', { defaultValue: 'Insert date & time' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makeFieldShape('slideNumber', deck))}
        >
          {t('slide.insertSlideNumber', { defaultValue: 'Insert slide number' })}
        </Button>
      </div>
      {selected && selected.fieldKind !== 'none' && (
        <p className="text-xs text-muted-foreground">
          {renderField(selected, props.slideIndex, deck.slides.length)}
        </p>
      )}

      <h4 className="mt-1 font-medium">{t('slide.object', { defaultValue: 'Object (OLE)' })}</h4>
      <select
        aria-label={t('a11y.oleProgram')}
        className={inputClass}
        value={oleProgram}
        onChange={(e) => setOleProgram(e.target.value)}
      >
        {OLE_PROGRAMS.map((program) => (
          <option key={program} value={program}>
            {program}
          </option>
        ))}
      </select>
      <input
        className={inputClass}
        placeholder={t('slide.oleSource', { defaultValue: 'From file (path)…' })}
        aria-label={t('slide.oleSource', { defaultValue: 'From file (path)…' })}
        value={oleSource}
        onChange={(e) => setOleSource(e.target.value)}
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={oleIcon} onChange={(e) => setOleIcon(e.target.checked)} />
        {t('slide.displayAsIcon', { defaultValue: 'Display as icon' })}
      </label>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => props.onInsertShape(makeOleShape(oleProgram, oleSource, oleIcon, deck))}
      >
        {t('slide.insertObject', { defaultValue: 'Insert object' })}
      </Button>
      {selected && (selected.oleProgram || selected.oleSource) && (
        <p className="text-xs text-muted-foreground">{oleVerdict(selected).note}</p>
      )}

      <h4 className="mt-1 font-medium">{t('slide.equation', { defaultValue: 'Equation' })}</h4>
      <div className="flex flex-wrap gap-1">
        {EQUATION_GALLERY.map((item) => (
          <Button
            variant="outline"
            size="sm"
            key={item.id}
            type="button"
            className={buttonClass}
            onClick={() => {
              setEquation(item.linear);
              props.onInsertShape(makeEquationShape(item.linear, deck));
            }}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <input
        className={inputClass}
        value={equation}
        onChange={(e) => setEquation(e.target.value)}
        aria-label={t('slide.equationLinear', { defaultValue: 'Linear format' })}
      />
      <p className="text-center text-lg">{linearToProfessional(equation)}</p>
      <div className="flex flex-wrap gap-1">
        {EQUATION_STRUCTURES.map((structure) => (
          <Button
            variant="outline"
            size="sm"
            key={structure.id}
            type="button"
            className={buttonClass}
            onClick={() => setEquation(`${equation} ${structure.template}`.trim())}
          >
            {structure.label}
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makeEquationShape(equation, deck))}
        >
          {t('slide.insertEquation', { defaultValue: 'Insert equation' })}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('slide.inkEquationStatus', {
          defaultValue: 'Ink equation recognition needs a recogniser — status only.',
        })}
      </p>

      <h4 className="mt-1 font-medium">{t('slide.symbol', { defaultValue: 'Symbol' })}</h4>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label={t('a11y.symbolFont')}
          className={inputClass}
          value={symbolFont}
          onChange={(e) => setSymbolFont(e.target.value)}
        >
          {SYMBOL_FONTS.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </select>
        <select
          aria-label="Symbol subset"
          className={inputClass}
          value={symbolSubset}
          onChange={(e) => setSymbolSubset(e.target.value)}
        >
          {SYMBOL_SUBSETS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-1">
        {[...(subset?.chars ?? '')].slice(0, 96).map((char) => (
          <Button
            variant="ghost"
            size="default"
            key={char}
            type="button"
            className="rounded-md border px-1.5 py-1 hover:bg-accent"
            aria-label={`${char} U+${charCodeOf(char)}`}
            onClick={() => insertChar(char)}
          >
            {char}
          </Button>
        ))}
      </div>
      <div className="flex gap-1">
        <input
          className={inputClass}
          placeholder={t('slide.charCode', { defaultValue: 'Character code (hex)' })}
          aria-label={t('slide.charCode', { defaultValue: 'Character code (hex)' })}
          value={symbolCode}
          onChange={(e) => setSymbolCode(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => insertChar(symbolFromCode(symbolCode))}
        >
          {symbolFromCode(symbolCode) || 'Insert'}
        </Button>
      </div>
      {recents.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {recents.map((char) => (
            <Button
              variant="ghost"
              size="default"
              key={char}
              type="button"
              className="rounded-md border px-1.5 py-1 hover:bg-accent"
              onClick={() => insertChar(char)}
            >
              {char}
            </Button>
          ))}
        </div>
      )}

      <h4 className="mt-1 font-medium">{t('slide.emoji', { defaultValue: 'Emoji' })}</h4>
      <input
        className={inputClass}
        placeholder={t('slide.searchEmoji', { defaultValue: 'Search emoji…' })}
        aria-label={t('slide.searchEmoji', { defaultValue: 'Search emoji…' })}
        value={emojiQuery}
        onChange={(e) => setEmojiQuery(e.target.value)}
      />
      <div className="flex flex-wrap gap-1">
        {searchEmoji(emojiQuery).map((emoji) => (
          <Button
            variant="ghost"
            size="default"
            key={emoji.char}
            type="button"
            className="rounded-md border px-1.5 py-1 hover:bg-accent"
            aria-label={emoji.name}
            onClick={() => insertChar(emoji.char)}
          >
            {emoji.char}
          </Button>
        ))}
      </div>
    </section>
  );
}
