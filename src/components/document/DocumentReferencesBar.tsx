import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AUTHORITY_CATEGORIES,
  analyseReferences,
  CITATION_STYLES,
  type CitationStyle,
  DEFAULT_TOC_OPTIONS,
  normalizeSource,
  SOURCE_TYPES,
  TOC_GALLERY,
  TOC_LEADERS,
  TOC_STYLES,
  type TocOptions,
} from '@/lib/document/references';
import type { TiptapNode } from '@/lib/document-types';

/**
 * Transient References bar (§7): contents, footnotes, citations,
 * captions, index, authorities. Entries derive from the document.
 * Contract: docs/plans/document-references.md.
 */

export type DocumentReferencesTab =
  'contents' | 'footnotes' | 'citations' | 'captions' | 'index' | 'authorities';

const SELECT_CLASS = 'h-7 rounded-md border border-border bg-background px-1 text-xs';
const LABEL_CLASS = 'flex flex-col gap-0.5 text-xs';

export function DocumentReferencesBar({
  editor,
  initialTab,
  onClose,
}: {
  editor: Editor;
  initialTab: DocumentReferencesTab;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [tab, setTab] = useState<DocumentReferencesTab>(initialTab);
  const [toc, setToc] = useState<TocOptions>(DEFAULT_TOC_OPTIONS);
  const [noteText, setNoteText] = useState('');
  const [noteKind, setNoteKind] = useState<'footnote' | 'endnote'>('footnote');
  const [captionLabel, setCaptionLabel] = useState('Figure');
  const [captionText, setCaptionText] = useState('');
  const [style, setStyle] = useState<CitationStyle>('apa');
  const [author, setAuthor] = useState('');
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('');
  const [sourceType, setSourceType] = useState<string>('book');
  const [indexMain, setIndexMain] = useState('');
  const [indexSub, setIndexSub] = useState('');
  const [authority, setAuthority] = useState('');
  const [category, setCategory] = useState<string>('Cases');
  const [, setTick] = useState(0);

  const doc = editor.getJSON() as TiptapNode;
  const analysis = useMemo(() => analyseReferences(doc, toc), [doc, toc]);
  const refresh = () => setTick((n) => n + 1);
  const insert = (content: unknown) => {
    editor
      .chain()
      .focus()
      .insertContent(content as never)
      .run();
    refresh();
  };

  const tabs: Array<[DocumentReferencesTab, string]> = [
    ['contents', t('document.refContents', 'Contents')],
    ['footnotes', t('document.refFootnotes', 'Footnotes')],
    ['citations', t('document.refCitations', 'Citations')],
    ['captions', t('document.refCaptions', 'Captions')],
    ['index', t('document.refIndex', 'Index')],
    ['authorities', t('document.refAuthorities', 'Authorities')],
  ];

  return (
    <div className="flex flex-col gap-2 border-b border-border p-2">
      <div className="flex items-center gap-1">
        {tabs.map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? 'secondary' : 'ghost'}
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
        <div className="flex-1" />
        <Button size="sm" variant="ghost" aria-label={t('common.close', 'Close')} onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} size={14} />
        </Button>
      </div>

      {tab === 'contents' && (
        <div className="flex flex-wrap items-end gap-2">
          <label className={LABEL_CLASS}>
            {t('document.refTocStyle', 'Style')}
            <select
              className={SELECT_CLASS}
              value={toc.style}
              onChange={(e) => setToc({ ...toc, style: e.target.value as TocOptions['style'] })}
            >
              {TOC_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="document-ref-levels" className={LABEL_CLASS}>
            {t('document.refLevels', 'Levels')}
            <Input
              id="document-ref-levels"
          <label className={LABEL_CLASS} htmlFor={`${fieldId}-refLevels`}>
              id={`${fieldId}-refLevels`}
              type="number"
              min={1}
              max={9}
              className="h-7 w-16"
              value={toc.levels}
              onChange={(e) => setToc({ ...toc, levels: Number(e.target.value) || 3 })}
            />
          </label>
          <label className={LABEL_CLASS}>
            {t('document.refLeader', 'Leader')}
            <select
              className={SELECT_CLASS}
              value={toc.leader}
              onChange={(e) => setToc({ ...toc, leader: e.target.value as TocOptions['leader'] })}
            >
              {TOC_LEADERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={toc.hyperlinks}
              onChange={(e) => setToc({ ...toc, hyperlinks: e.target.checked })}
            />
            {t('document.refHyperlinks', 'Hyperlinks instead of page numbers')}
          </label>
          {TOC_GALLERY.map((gallery) => (
            <Button
              key={gallery.id}
              size="sm"
              variant="outline"
              onClick={() =>
                insert({ type: 'documentToc', attrs: { options: { ...toc, ...gallery.options } } })
              }
            >
              {gallery.id}
            </Button>
          ))}
          <Button
            size="sm"
            onClick={() => insert({ type: 'documentToc', attrs: { options: toc } })}
          >
            {t('document.refInsertToc', 'Insert table of contents')}
          </Button>
          <div className="w-full text-xs text-muted-foreground">
            {analysis.toc.map((entry) => (
              <div
                key={`${entry.slug}-${entry.text}`}
                style={{ paddingLeft: (entry.level - 1) * 16 }}
              >
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'footnotes' && (
        <div className="flex flex-wrap items-end gap-2">
          <label className={LABEL_CLASS}>
            {t('document.refNoteKind', 'Kind')}
            <select
              className={SELECT_CLASS}
              value={noteKind}
              onChange={(e) => setNoteKind(e.target.value as 'footnote' | 'endnote')}
            >
              <option value="footnote">{t('document.refFootnote', 'Footnote')}</option>
              <option value="endnote">{t('document.refEndnote', 'Endnote')}</option>
            </select>
          </label>
          <label htmlFor="document-ref-note-text" className={`${LABEL_CLASS} flex-1`}>
            {t('document.refNoteText', 'Note text')}
            <Input
              id="document-ref-note-text"
          <label className={`${LABEL_CLASS} flex-1`} htmlFor={`${fieldId}-refNoteText`}>
              id={`${fieldId}-refNoteText`}
              className="h-7"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
          </label>
          <Button
            size="sm"
            onClick={() =>
              insert({
                type: 'footnoteReference',
                attrs: { id: `note-${Date.now()}`, kind: noteKind, text: noteText },
              })
            }
          >
            {t('document.refInsertNote', 'Insert note')}
          </Button>
          <div className="w-full text-xs text-muted-foreground">
            {analysis.notes.map((note) => (
              <div key={note.id}>
                {note.mark}. {note.text} ({note.kind})
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'citations' && (
        <div className="flex flex-wrap items-end gap-2">
          <label className={LABEL_CLASS}>
            {t('document.refStyle', 'Style')}
            <select
              className={SELECT_CLASS}
              value={style}
              onChange={(e) => setStyle(e.target.value as CitationStyle)}
            >
              {CITATION_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL_CLASS}>
            {t('document.refSourceType', 'Type')}
            <select
              className={SELECT_CLASS}
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
            >
              {SOURCE_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="document-ref-author" className={LABEL_CLASS}>
            {t('document.refAuthor', 'Author')}
            <Input
              id="document-ref-author"
          <label className={LABEL_CLASS} htmlFor={`${fieldId}-refAuthor`}>
              id={`${fieldId}-refAuthor`}
              className="h-7"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
          </label>
          <label htmlFor="document-ref-title" className={`${LABEL_CLASS} flex-1`}>
            {t('document.refTitle', 'Title')}
            <Input
              id="document-ref-title"
          <label className={`${LABEL_CLASS} flex-1`} htmlFor={`${fieldId}-refTitle`}>
              id={`${fieldId}-refTitle`}
              className="h-7"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label htmlFor="document-ref-year" className={LABEL_CLASS}>
            {t('document.refYear', 'Year')}
            <Input
              id="document-ref-year"
          <label className={LABEL_CLASS} htmlFor={`${fieldId}-refYear`}>
              id={`${fieldId}-refYear`}
              className="h-7 w-20"
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
          </label>
          <Button
            size="sm"
            onClick={() =>
              insert({
                type: 'citation',
                attrs: {
                  style,
                  source: normalizeSource({ type: sourceType, authors: author, title, year }),
                },
              })
            }
          >
            {t('document.refInsertCitation', 'Insert citation')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              insert({
                type: 'documentBibliography',
                attrs: { options: { style, title: t('document.refBibliography', 'Bibliography') } },
              })
            }
          >
            {t('document.refInsertBibliography', 'Insert bibliography')}
          </Button>
          <div className="w-full text-xs text-muted-foreground">
            {analysis.sources.map((source) => (
              <div key={source.id}>
                {source.authors.join('; ')} — {source.title} ({source.year})
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'captions' && (
        <div className="flex flex-wrap items-end gap-2">
          <label htmlFor="document-ref-caption-label" className={LABEL_CLASS}>
            {t('document.refCaptionLabel', 'Label')}
            <Input
              id="document-ref-caption-label"
          <label className={LABEL_CLASS} htmlFor={`${fieldId}-refCaptionLabel`}>
              id={`${fieldId}-refCaptionLabel`}
              className="h-7 w-28"
              value={captionLabel}
              onChange={(e) => setCaptionLabel(e.target.value)}
            />
          </label>
          <label htmlFor="document-ref-caption-text" className={`${LABEL_CLASS} flex-1`}>
            {t('document.refCaptionText', 'Caption')}
            <Input
              id="document-ref-caption-text"
          <label className={`${LABEL_CLASS} flex-1`} htmlFor={`${fieldId}-refCaptionText`}>
              id={`${fieldId}-refCaptionText`}
              className="h-7"
              value={captionText}
              onChange={(e) => setCaptionText(e.target.value)}
            />
          </label>
          <Button
            size="sm"
            onClick={() =>
              insert({ type: 'documentCaption', attrs: { label: captionLabel, text: captionText } })
            }
          >
            {t('document.refInsertCaption', 'Insert caption')}
          </Button>
          <div className="w-full text-xs text-muted-foreground">
            {analysis.captions.map((caption) => (
              <div key={caption.display}>{caption.display}</div>
            ))}
          </div>
        </div>
      )}

      {tab === 'index' && (
        <div className="flex flex-wrap items-end gap-2">
          <label htmlFor="document-ref-index-main" className={LABEL_CLASS}>
            {t('document.refIndexMain', 'Main entry')}
            <Input
              id="document-ref-index-main"
          <label className={LABEL_CLASS} htmlFor={`${fieldId}-refIndexMain`}>
              id={`${fieldId}-refIndexMain`}
              className="h-7"
              value={indexMain}
              onChange={(e) => setIndexMain(e.target.value)}
            />
          </label>
          <label htmlFor="document-ref-index-sub" className={LABEL_CLASS}>
            {t('document.refIndexSub', 'Subentry')}
            <Input
              id="document-ref-index-sub"
          <label className={LABEL_CLASS} htmlFor={`${fieldId}-refIndexSub`}>
              id={`${fieldId}-refIndexSub`}
              className="h-7"
              value={indexSub}
              onChange={(e) => setIndexSub(e.target.value)}
            />
          </label>
          <Button
            size="sm"
            onClick={() => insert({ type: 'indexMark', attrs: { main: indexMain, sub: indexSub } })}
          >
            {t('document.refMarkEntry', 'Mark entry')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => insert({ type: 'documentIndex', attrs: { options: {} } })}
          >
            {t('document.refInsertIndex', 'Insert index')}
          </Button>
          <div className="w-full text-xs text-muted-foreground">
            {analysis.index.map((entry) => (
              <div key={entry.main}>
                {entry.main} ({entry.count})
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'authorities' && (
        <div className="flex flex-wrap items-end gap-2">
          <label className={LABEL_CLASS}>
            {t('document.refCategory', 'Category')}
            <select
              className={SELECT_CLASS}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {AUTHORITY_CATEGORIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="document-ref-long-citation" className={`${LABEL_CLASS} flex-1`}>
            {t('document.refLongCitation', 'Long citation')}
            <Input
              id="document-ref-long-citation"
          <label className={`${LABEL_CLASS} flex-1`} htmlFor={`${fieldId}-refLongCitation`}>
              id={`${fieldId}-refLongCitation`}
              className="h-7"
              value={authority}
              onChange={(e) => setAuthority(e.target.value)}
            />
          </label>
          <Button
            size="sm"
            onClick={() =>
              insert({ type: 'authorityMark', attrs: { category, longCitation: authority } })
            }
          >
            {t('document.refMarkCitation', 'Mark citation')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => insert({ type: 'documentAuthorities', attrs: { options: {} } })}
          >
            {t('document.refInsertAuthorities', 'Insert table of authorities')}
          </Button>
          <div className="w-full text-xs text-muted-foreground">
            {analysis.authorities.map((group) => (
              <div key={group.category}>
                {group.category}: {group.entries.map((e) => e.citation).join('; ')}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
