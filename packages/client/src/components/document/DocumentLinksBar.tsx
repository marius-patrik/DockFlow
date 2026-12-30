import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { classifyHref } from '@/lib/document/classify-href';
import { collectBookmarks } from '@/lib/document/collect-bookmarks';
import { collectCrossReferenceTargets } from '@/lib/document/collect-cross-reference-targets';
import { collectHeadings } from '@/lib/document/collect-headings';
import { crossReferenceDisplay } from '@/lib/document/cross-reference-display';
import { headingSlug } from '@/lib/document/heading-slug';
import { isSafeHref } from '@/lib/document/is-safe-href';
import {
  CROSS_REFERENCE_MODES,
  CROSS_REFERENCE_TYPES,
  type CrossReferenceMode,
  type CrossReferenceTarget,
  type CrossReferenceType,
  type HyperlinkKind,
  TARGET_FRAMES,
} from '@/lib/document/links';
import { normalizeHyperlink } from '@/lib/document/normalize-hyperlink';
import { sortBookmarks } from '@/lib/document/sort-bookmarks';
import { suggestBookmarkName } from '@/lib/document/suggest-bookmark-name';
import { validateBookmarkName } from '@/lib/document/validate-bookmark-name';
import type { TiptapNode } from '@/lib/document-types';

/**
 * Transient Insert > Links bar (find/insert-bar pattern, no in-panel
 * toolbar): hyperlink insert/edit/remove (web/email/file/place,
 * display text, ScreenTip tooltip, target frame), bookmarks
 * (add/go-to/delete, hidden, sort), and cross-references.
 * Engine: packages/client/src/lib/document/links.ts; contract
 * .agents/notes/requirements/document-links.md.
 */

export type DocumentLinksTab = 'hyperlink' | 'bookmark' | 'cross-reference';

const SELECT_CLASS = 'h-7 rounded-md border border-border bg-background px-1 text-xs';
const LABEL_CLASS = 'flex flex-col gap-0.5 text-xs';

/** Position of a bookmark/heading/cross-reference target in the doc. */
function findTargetPos(editor: Editor, target: CrossReferenceTarget): number | null {
  let found: number | null = null;
  const counters = new Map<string, number>();
  const seenSlugs = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    const name = node.type.name;
    if (target.type === 'bookmark' && name === 'bookmark' && node.attrs?.name === target.id) {
      found = pos;
      return false;
    }
    if (target.type === 'heading' && name === 'heading') {
      const base = headingSlug(node.textContent.trim());
      const count = (seenSlugs.get(base) ?? 0) + 1;
      seenSlugs.set(base, count);
      if ((count === 1 ? base : `${base}-${count}`) === target.id) {
        found = pos + 1;
        return false;
      }
    }
    if (name === 'documentCaption') {
      const count = (counters.get('caption') ?? 0) + 1;
      counters.set('caption', count);
      if (target.type === 'caption' && target.id === `caption-${count}`) {
        found = pos;
        return false;
      }
    }
    const numberedType =
      name === 'image'
        ? 'figure'
        : name === 'table'
          ? 'table'
          : name === 'footnote'
            ? 'footnote'
            : name === 'endnote'
              ? 'endnote'
              : name === 'equation'
                ? 'equation'
                : null;
    if (numberedType) {
      const number = (counters.get(numberedType) ?? 0) + 1;
      counters.set(numberedType, number);
      if (target.type === numberedType && target.number === number) {
        found = pos;
        return false;
      }
    }
    return true;
  });
  return found;
}

/** Ctrl+click follow: place links scroll, external open in frame. */
export function followDocumentLink(editor: Editor, href: string, target?: string | null): boolean {
  if (!isSafeHref(href)) return false;
  if (href.startsWith('#')) {
    const id = href.slice(1);
    const targets = collectAllCrossReferenceTargets(editor.getJSON() as TiptapNode);
    const match =
      targets.find((entry) => entry.id === id && entry.type === 'bookmark') ??
      targets.find((entry) => entry.id === id);
    if (!match) return false;
    const pos = findTargetPos(editor, match);
    if (pos === null) return false;
    editor.chain().focus().setTextSelection(pos).scrollIntoView().run();
    return true;
  }
  window.open(href, target || '_blank', 'noopener,noreferrer');
  return true;
}

export function DocumentLinksBar({
  editor,
  initialTab,
  onClose,
}: {
  editor: Editor;
  initialTab: DocumentLinksTab;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<DocumentLinksTab>(initialTab);
  const [tick, setTick] = useState(0);
  const bump = () => setTick((value) => value + 1);
  void tick;

  const doc = editor.getJSON() as TiptapNode;
  const bookmarks = useMemo(() => collectBookmarks(doc), [doc]);
  const headings = useMemo(() => collectHeadings(doc), [doc]);
  const targets = useMemo(() => collectAllCrossReferenceTargets(doc), [doc]);

  const selectionText = editor.state.doc.textBetween(
    editor.state.selection.from,
    editor.state.selection.to,
    ' ',
  );
  const currentLink = editor.getAttributes('link') as {
    href?: string;
    title?: string;
    target?: string;
  };
  const [kind, setKind] = useState<HyperlinkKind>(
    currentLink.href ? classifyHref(currentLink.href) : 'web',
  );
  const [address, setAddress] = useState(
    currentLink.href?.startsWith('#')
      ? currentLink.href.slice(1)
      : (currentLink.href ?? '').replace(/^mailto:/, ''),
  );
  const [displayText, setDisplayText] = useState(selectionText);
  const [tooltip, setTooltip] = useState(currentLink.title ?? '');
  const [targetFrame, setTargetFrame] = useState(currentLink.target ?? '_self');
  const [subject, setSubject] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [bookmarkName, setBookmarkName] = useState(() => suggestBookmarkName(selectionText));
  const [showHidden, setShowHidden] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'location'>('name');

  const [xrefType, setXrefType] = useState<CrossReferenceType>('heading');
  const [xrefMode, setXrefMode] = useState<CrossReferenceMode>('full');
  const [xrefAsLink, setXrefAsLink] = useState(true);
  const [xrefId, setXrefId] = useState('');
  const xrefTargets = targets.filter((target) => target.type === xrefType);
  const xrefTarget = xrefTargets.find((target) => target.id === xrefId) ?? xrefTargets[0];

  const applyHyperlink = () => {
    const normalized = normalizeHyperlink({
      kind,
      address,
      displayText,
      tooltip,
      targetFrame,
      subject,
    });
    if (!normalized.ok) {
      setError(normalized.error);
      return;
    }
    setError(null);
    const attrs = {
      href: normalized.href,
      target: normalized.target,
      title: normalized.tooltip,
    };
    const { from, to, empty } = editor.state.selection;
    if (empty && !editor.isActive('link')) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text: normalized.displayText,
          marks: [{ type: 'link', attrs }],
        } as never)
        .run();
    } else if (normalized.displayText && normalized.displayText !== selectionText && !empty) {
      // Edited display text replaces the selection, keeping its marks.
      const marks = editor.state.doc
        .resolve(from)
        .marks()
        .filter((mark) => mark.type.name !== 'link')
        .map((mark) => ({ type: mark.type.name, attrs: mark.attrs }));
      editor
        .chain()
        .focus()
        .insertContentAt({ from, to }, {
          type: 'text',
          text: normalized.displayText,
          marks: [...marks, { type: 'link', attrs }],
        } as never)
        .run();
    } else {
      editor.chain().focus().extendMarkRange('link').setMark('link', attrs).run();
    }
    onClose();
  };

  const removeHyperlink = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    onClose();
  };

  const addBookmark = () => {
    const name = bookmarkName.trim();
    const validation = validateBookmarkName(name);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    setError(null);
    // Re-adding an existing name moves the bookmark (Word behaviour).
    let existing: number | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'bookmark' && node.attrs?.name === name) existing = pos;
      return existing === null;
    });
    const chain = editor.chain().focus();
    if (existing !== null) chain.deleteRange({ from: existing, to: existing + 1 });
    chain
      .insertContentAt(editor.state.selection.from, { type: 'bookmark', attrs: { name } } as never)
      .run();
    bump();
  };

  const goToBookmark = (name: string) => {
    const target = targets.find((entry) => entry.type === 'bookmark' && entry.id === name);
    if (!target) return;
    const pos = findTargetPos(editor, target);
    if (pos !== null)
      editor
        .chain()
        .focus()
        .setTextSelection(pos + 1)
        .scrollIntoView()
        .run();
  };

  const deleteBookmark = (name: string) => {
    let existing: number | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'bookmark' && node.attrs?.name === name) existing = pos;
      return existing === null;
    });
    if (existing !== null) {
      editor
        .chain()
        .focus()
        .deleteRange({ from: existing, to: existing + 1 })
        .run();
      bump();
    }
  };

  const insertCrossReference = () => {
    if (!xrefTarget) return;
    const pos = findTargetPos(editor, xrefTarget);
    const cursor = editor.state.selection.from;
    const display = crossReferenceDisplay(
      xrefTarget,
      xrefMode,
      pos === null ? undefined : pos < cursor ? xrefTarget.order + 1 : xrefTarget.order - 1,
    );
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'text',
        text: display,
        ...(xrefAsLink ? { marks: [{ type: 'link', attrs: { href: `#${xrefTarget.id}` } }] } : {}),
      } as never)
      .run();
    onClose();
  };

  const visibleBookmarks = sortBookmarks(
    bookmarks.filter((bookmark) => showHidden || !bookmark.hidden),
    sortBy,
  );

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex items-center gap-1">
        {(
          [
            ['hyperlink', t('document.linkHyperlink', 'Hyperlink')],
            ['bookmark', t('document.linkBookmark', 'Bookmark')],
            ['cross-reference', t('document.linkCrossReference', 'Cross-reference')],
          ] as Array<[DocumentLinksTab, string]>
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={tab === value ? 'default' : 'ghost'}
            className="h-7 text-xs"
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>

      {tab === 'hyperlink' ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className={LABEL_CLASS}>
            <span className="text-muted-foreground">{t('document.linkKind', 'Link to')}</span>
            <select
              className={SELECT_CLASS}
              value={kind}
              aria-label={t('document.linkKind', 'Link to')}
              onChange={(event) => setKind(event.target.value as HyperlinkKind)}
            >
              <option value="web">{t('document.linkKindWeb', 'Web page')}</option>
              <option value="email">{t('document.linkKindEmail', 'Email address')}</option>
              <option value="file">{t('document.linkKindFile', 'File')}</option>
              <option value="place">{t('document.linkKindPlace', 'Place in this document')}</option>
            </select>
          </label>
          {kind === 'place' ? (
            <label className={LABEL_CLASS}>
              <span className="text-muted-foreground">{t('document.linkPlace', 'Place')}</span>
              <select
                className={SELECT_CLASS}
                value={address}
                aria-label={t('document.linkPlace', 'Place')}
                onChange={(event) => setAddress(event.target.value)}
              >
                <option value="">{t('document.linkPlaceChoose', 'Choose…')}</option>
                {bookmarks.map((bookmark) => (
                  <option key={`b-${bookmark.name}`} value={bookmark.name}>
                    {bookmark.name}
                  </option>
                ))}
                {headings.map((heading) => (
                  <option key={`h-${heading.slug}`} value={heading.slug}>
                    {heading.text || heading.slug}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className={LABEL_CLASS} htmlFor="document-link-address">
              <span className="text-muted-foreground">
                {kind === 'email'
                  ? t('document.linkEmail', 'Email address')
                  : kind === 'file'
                    ? t('document.linkFile', 'File path')
                    : t('document.linkAddress', 'Address')}
              </span>
              <Input
                id="document-link-address"
                value={address}
                autoFocus
                placeholder={
                  kind === 'email'
                    ? 'name@example.com'
                    : kind === 'file'
                      ? 'docs/file.pdf'
                      : 'https://…'
                }
                className="h-7 w-64 text-xs"
                onChange={(event) => setAddress(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') applyHyperlink();
                  if (event.key === 'Escape') onClose();
                }}
              />
            </label>
          )}
          {kind === 'email' ? (
            <label className={LABEL_CLASS} htmlFor="document-link-subject">
              <span className="text-muted-foreground">{t('document.linkSubject', 'Subject')}</span>
              <Input
                id="document-link-subject"
                value={subject}
                className="h-7 w-40 text-xs"
                onChange={(event) => setSubject(event.target.value)}
              />
            </label>
          ) : null}
          <label className={LABEL_CLASS} htmlFor="document-link-display">
            <span className="text-muted-foreground">
              {t('document.linkDisplayText', 'Text to display')}
            </span>
            <Input
              id="document-link-display"
              value={displayText}
              className="h-7 w-48 text-xs"
              onChange={(event) => setDisplayText(event.target.value)}
            />
          </label>
          <label className={LABEL_CLASS} htmlFor="document-link-tooltip">
            <span className="text-muted-foreground">{t('document.linkTooltip', 'Tooltip')}</span>
            <Input
              id="document-link-tooltip"
              value={tooltip}
              className="h-7 w-40 text-xs"
              onChange={(event) => setTooltip(event.target.value)}
            />
          </label>
          <label className={LABEL_CLASS}>
            <span className="text-muted-foreground">
              {t('document.linkTargetFrame', 'Target frame')}
            </span>
            <select
              className={SELECT_CLASS}
              value={targetFrame}
              aria-label={t('document.linkTargetFrame', 'Target frame')}
              onChange={(event) => setTargetFrame(event.target.value)}
            >
              {TARGET_FRAMES.map((frame) => (
                <option key={frame} value={frame}>
                  {frame === '_self'
                    ? t('document.linkFrameSelf', 'Same frame')
                    : frame === '_blank'
                      ? t('document.linkFrameBlank', 'New window')
                      : frame}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" className="h-7 text-xs" onClick={applyHyperlink}>
            {t('document.apply', 'Apply')}
          </Button>
          {editor.isActive('link') ? (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={removeHyperlink}>
              {t('document.removeLink', 'Remove link')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {tab === 'bookmark' ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className={LABEL_CLASS} htmlFor="document-bookmark-name">
            <span className="text-muted-foreground">
              {t('document.bookmarkName', 'Bookmark name')}
            </span>
            <Input
              id="document-bookmark-name"
              value={bookmarkName}
              autoFocus
              className="h-7 w-48 text-xs"
              onChange={(event) => setBookmarkName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addBookmark();
                if (event.key === 'Escape') onClose();
              }}
            />
          </label>
          <Button size="sm" className="h-7 text-xs" onClick={addBookmark}>
            {t('document.bookmarkAdd', 'Add')}
          </Button>
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(event) => setShowHidden(event.target.checked)}
            />
            {t('document.bookmarkHidden', 'Hidden bookmarks')}
          </label>
          <label className={LABEL_CLASS}>
            <span className="text-muted-foreground">{t('document.bookmarkSort', 'Sort by')}</span>
            <select
              className={SELECT_CLASS}
              value={sortBy}
              aria-label={t('document.bookmarkSort', 'Sort by')}
              onChange={(event) => setSortBy(event.target.value as 'name' | 'location')}
            >
              <option value="name">{t('document.bookmarkSortName', 'Name')}</option>
              <option value="location">{t('document.bookmarkSortLocation', 'Location')}</option>
            </select>
          </label>
          <div className="flex max-h-28 w-full flex-col overflow-y-auto">
            {visibleBookmarks.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                {t('document.bookmarkNone', 'No bookmarks in this document.')}
              </span>
            ) : (
              visibleBookmarks.map((bookmark) => (
                <div key={bookmark.name} className="flex items-center gap-1 text-xs">
                  <span className="min-w-40 font-mono">{bookmark.name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1 text-xs"
                    onClick={() => goToBookmark(bookmark.name)}
                  >
                    {t('document.bookmarkGoTo', 'Go to')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1 text-xs"
                    onClick={() => deleteBookmark(bookmark.name)}
                  >
                    {t('document.remove', 'Remove')}
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {tab === 'cross-reference' ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className={LABEL_CLASS}>
            <span className="text-muted-foreground">
              {t('document.xrefType', 'Reference type')}
            </span>
            <select
              className={SELECT_CLASS}
              value={xrefType}
              aria-label={t('document.xrefType', 'Reference type')}
              onChange={(event) => {
                setXrefType(event.target.value as CrossReferenceType);
                setXrefId('');
              }}
            >
              {CROSS_REFERENCE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`document.xrefTypeName.${type}`, type)}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL_CLASS}>
            <span className="text-muted-foreground">{t('document.xrefTarget', 'For which')}</span>
            <select
              className={`${SELECT_CLASS} max-w-72`}
              value={xrefTarget?.id ?? ''}
              aria-label={t('document.xrefTarget', 'For which')}
              onChange={(event) => setXrefId(event.target.value)}
            >
              {xrefTargets.length === 0 ? (
                <option value="">{t('document.xrefNone', 'None in this document')}</option>
              ) : (
                xrefTargets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.text && target.text !== target.label
                      ? `${target.label} — ${target.text}`
                      : target.label}
                  </option>
                ))
              )}
            </select>
          </label>
          <label className={LABEL_CLASS}>
            <span className="text-muted-foreground">{t('document.xrefMode', 'Insert as')}</span>
            <select
              className={SELECT_CLASS}
              value={xrefMode}
              aria-label={t('document.xrefMode', 'Insert as')}
              onChange={(event) => setXrefMode(event.target.value as CrossReferenceMode)}
            >
              {CROSS_REFERENCE_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`document.xrefModeName.${mode}`, mode)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={xrefAsLink}
              onChange={(event) => setXrefAsLink(event.target.checked)}
            />
            {t('document.xrefAsHyperlink', 'Insert as hyperlink')}
          </label>
          <Button
            size="sm"
            className="h-7 text-xs"
            disabled={!xrefTarget}
            onClick={insertCrossReference}
          >
            {t('document.insert', 'Insert')}
          </Button>
        </div>
      ) : null}

      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </div>
  );
}
