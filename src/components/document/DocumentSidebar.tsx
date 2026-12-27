import { BookTextIcon, LayersIcon, MessageSquareIcon, SettingsIcon } from 'lucide-animated';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelSidebar } from '@/components/PanelSidebar';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { DocumentComment, PageSetup } from '@/lib/document';
import {
  characterStyleCss,
  DOCUMENT_STYLES,
  paragraphStyleCss,
  resolveDocumentStyle,
} from '@/lib/document/styles';
import type { OutlineEntry } from '@/lib/document-outline';

/**
 * App sidebar for the Document panel (outline / comments / page setup),
 * styled like the main sidebar + PdfSidebar: shell-surface background,
 * tab row, accent hover rows.
 */

/** Inline CSS text (from the styles engine) as a React style object. */
function cssTextToStyleObject(css: string): Record<string, string> {
  return Object.fromEntries(
    css
      .split(';')
      .map((part) => part.split(':').map((piece) => piece.trim()))
      .filter(([name, value]) => name && value)
      .map(([name, value]) => [
        name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
        value,
      ]),
  );
}

export type DocumentSidebarTab = 'outline' | 'styles' | 'comments' | 'page';

interface Props {
  tab: DocumentSidebarTab;
  onTabChange: (tab: DocumentSidebarTab) => void;
  outline: OutlineEntry[];
  onOutlineJump: (entry: OutlineEntry) => void;
  comments: DocumentComment[];
  pendingQuote: string | null;
  author: string;
  onAddComment: (text: string) => void;
  onCancelPendingComment: () => void;
  onCommentJump: (comment: DocumentComment) => void;
  onCommentResolve: (id: string) => void;
  onCommentDelete: (id: string) => void;
  pageSetup: PageSetup;
  onPageSetup: (setup: PageSetup) => void;
  /** Style ids present in the document (Styles pane "in use" filter). */
  stylesInUse: Set<string>;
  /** Paragraph style at the cursor, for the current-style marker. */
  currentStyleId: string;
  onApplyStyle: (styleId: string, kind: 'paragraph' | 'character') => void;
}

export function DocumentSidebar({
  tab,
  onTabChange,
  outline,
  onOutlineJump,
  comments,
  pendingQuote,
  author,
  onAddComment,
  onCancelPendingComment,
  onCommentJump,
  onCommentResolve,
  onCommentDelete,
  pageSetup,
  onPageSetup,
  stylesInUse,
  currentStyleId,
  onApplyStyle,
}: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [styleFilter, setStyleFilter] = useState<'recommended' | 'all' | 'in-use'>('recommended');
  const tabs: Array<{ id: DocumentSidebarTab; label: string; icon: typeof BookTextIcon }> = [
    { id: 'outline', label: t('document.outline', 'Outline'), icon: BookTextIcon },
    { id: 'styles', label: t('document.styles', 'Styles'), icon: LayersIcon },
    { id: 'comments', label: t('document.comments', 'Comments'), icon: MessageSquareIcon },
    { id: 'page', label: t('document.pageSetup', 'Page'), icon: SettingsIcon },
  ];

  return (
    <PanelSidebar
      id="document"
      side="left"
      defaultWidth={224}
      className="flex flex-col bg-(--shell-background) text-(--shell-foreground)"
    >
      <div className="flex shrink-0 items-center gap-0.5 p-2 pb-1" role="tablist">
        {tabs.map(({ id, label, icon }) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? 'secondary' : 'ghost'}
            className="h-7 flex-1 px-1 text-xs"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTabChange(id)}
          >
            <HoverAnimatedIcon icon={icon} size={14} />
            <span className="truncate">{label}</span>
            {id === 'comments' && comments.filter((c) => !c.resolved).length > 0 ? (
              <span className="text-[10px] opacity-60">
                {comments.filter((c) => !c.resolved).length}
              </span>
            ) : null}
          </Button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {tab === 'outline' ? (
          outline.length === 0 ? (
            <p className="p-2 text-xs opacity-60">
              {t('document.noOutline', 'No headings yet. Add a heading to build the outline.')}
            </p>
          ) : (
            outline.map((entry) => (
              <button
                key={`${entry.blockIndex}-${entry.text}`}
                type="button"
                className="flex w-full items-center rounded-md px-2 py-1 text-left text-xs hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
                style={{ paddingLeft: `${0.5 + (entry.level - 1) * 0.75}rem` }}
                onClick={() => onOutlineJump(entry)}
              >
                <span className="truncate">{entry.text}</span>
              </button>
            ))
          )
        ) : null}

        {tab === 'styles' ? (
          <div className="grid gap-1 p-1">
            <select
              className="h-7 rounded-md border border-input bg-transparent px-1 text-xs"
              value={styleFilter}
              aria-label={t('document.styleFilter', 'Show styles')}
              onChange={(event) =>
                setStyleFilter(event.target.value as 'recommended' | 'all' | 'in-use')
              }
            >
              <option value="recommended">{t('document.stylesRecommended', 'Recommended')}</option>
              <option value="all">{t('document.stylesAll', 'All styles')}</option>
              <option value="in-use">{t('document.stylesInUse', 'In use')}</option>
            </select>
            {DOCUMENT_STYLES.filter(
              (style) =>
                styleFilter === 'all' ||
                (styleFilter === 'recommended' ? style.recommended : stylesInUse.has(style.id)),
            ).map((style) => {
              const resolved = resolveDocumentStyle(style.id);
              const sizePt = resolved?.character.format.fontSizePt ?? null;
              // Preview in the style's own formatting, capped so
              // Title/Heading rows stay pane-sized.
              const previewCss = [
                style.kind === 'paragraph'
                  ? paragraphStyleCss(style.id)
                  : characterStyleCss(style.id),
                sizePt && sizePt > 15 ? `font-size: 15pt` : '',
                'margin: 0',
              ]
                .filter(Boolean)
                .join('; ');
              return (
                <button
                  key={style.id}
                  type="button"
                  className={`flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
                    style.id === currentStyleId ? 'bg-(--shell-accent)' : ''
                  }`}
                  onClick={() => onApplyStyle(style.id, style.kind)}
                >
                  <span
                    className="min-w-0 flex-1 truncate"
                    style={cssTextToStyleObject(previewCss)}
                  >
                    {style.name}
                  </span>
                  <span className="shrink-0 text-[10px] opacity-50">
                    {style.kind === 'paragraph' ? '¶' : 'a'}
                  </span>
                </button>
              );
            })}
            {styleFilter === 'in-use' && stylesInUse.size === 0 ? (
              <p className="p-2 text-xs opacity-60">
                {t('document.noStylesInUse', 'No styles in use yet.')}
              </p>
            ) : null}
          </div>
        ) : null}

        {tab === 'comments' ? (
          <div className="grid gap-2 p-1">
            {pendingQuote !== null ? (
              <div className="grid gap-1.5 rounded-md border border-border p-2">
                <span className="text-[11px] font-medium">
                  {t('document.newComment', 'New comment')}
                </span>
                {pendingQuote ? (
                  <blockquote className="border-l-2 border-border pl-2 text-[11px] italic opacity-70">
                    {pendingQuote.slice(0, 160)}
                  </blockquote>
                ) : null}
                <Textarea
                  value={draft}
                  autoFocus
                  rows={3}
                  placeholder={t('document.commentPlaceholder', 'Write a comment…')}
                  className="text-xs"
                  onChange={(event) => setDraft(event.target.value)}
                />
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    className="h-7 flex-1 text-xs"
                    disabled={!draft.trim()}
                    onClick={() => {
                      onAddComment(draft.trim());
                      setDraft('');
                    }}
                  >
                    {t('document.addComment', 'Comment')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() => {
                      setDraft('');
                      onCancelPendingComment();
                    }}
                  >
                    {t('document.cancel', 'Cancel')}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-[11px] opacity-60">
                {t(
                  'document.commentHint',
                  'Select text in the editor and use the comment button, or comment on the whole document.',
                )}
              </p>
            )}
            {comments.length === 0 && pendingQuote === null ? (
              <p className="text-xs opacity-60">{t('document.noComments', 'No comments yet.')}</p>
            ) : null}
            {comments.map((comment) => (
              <div
                key={comment.id}
                className={`grid gap-1 rounded-md border border-border p-2 ${comment.resolved ? 'opacity-50' : ''}`}
              >
                {comment.quote ? (
                  <button
                    type="button"
                    className="border-l-2 border-border pl-2 text-left text-[11px] italic opacity-70 hover:opacity-100"
                    onClick={() => onCommentJump(comment)}
                  >
                    {comment.quote.slice(0, 160)}
                  </button>
                ) : null}
                <p className="text-xs">{comment.text}</p>
                <div className="flex items-center gap-1 text-[10px] opacity-60">
                  <span className="truncate">
                    {comment.author || author} · {new Date(comment.createdAt).toLocaleDateString()}
                  </span>
                  <span className="flex-1" />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="size-6 p-0"
                    aria-label={t('document.resolveComment', 'Resolve')}
                    onClick={() => onCommentResolve(comment.id)}
                  >
                    <Check className="size-[13px]" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="size-6 p-0"
                    aria-label={t('document.deleteComment', 'Delete comment')}
                    onClick={() => onCommentDelete(comment.id)}
                  >
                    <Trash2 className="size-[13px]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'page' ? (
          <div className="grid gap-3 p-1.5">
            <div className="grid gap-1">
              <Label className="text-[11px]">{t('document.paper', 'Paper size')}</Label>
              <select
                className="h-7 rounded-md border border-input bg-transparent px-1 text-xs"
                value={pageSetup.paper}
                onChange={(event) =>
                  onPageSetup({ ...pageSetup, paper: event.target.value as PageSetup['paper'] })
                }
              >
                <option value="a4">A4</option>
                <option value="us-letter">US Letter</option>
                <option value="a5">A5</option>
                <option value="a3">A3</option>
              </select>
            </div>
            <div className="grid gap-1">
              <Label className="text-[11px]">
                {t('document.margins', 'Margins (cm)')}: {pageSetup.marginCm}
              </Label>
              <input
                type="range"
                min={0.5}
                max={5}
                step={0.1}
                value={pageSetup.marginCm}
                onChange={(event) =>
                  onPageSetup({ ...pageSetup, marginCm: Number(event.target.value) })
                }
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-[11px]">{t('document.font', 'Font')}</Label>
              <select
                className="h-7 rounded-md border border-input bg-transparent px-1 text-xs"
                value={pageSetup.fontFamily}
                onChange={(event) => onPageSetup({ ...pageSetup, fontFamily: event.target.value })}
              >
                {[
                  'DejaVu Serif',
                  'DejaVu Sans',
                  'Liberation Serif',
                  'Liberation Sans',
                  'New Computer Modern',
                ].map((font) => (
                  <option key={font} value={font}>
                    {font}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <Label className="text-[11px]">
                {t('document.fontSize', 'Font size (pt)')}: {pageSetup.fontSizePt}
              </Label>
              <input
                type="range"
                min={8}
                max={18}
                step={0.5}
                value={pageSetup.fontSizePt}
                onChange={(event) =>
                  onPageSetup({ ...pageSetup, fontSizePt: Number(event.target.value) })
                }
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-[11px]">{t('document.header', 'Header')}</Label>
              <Input
                value={pageSetup.header}
                className="h-7 text-xs"
                onChange={(event) => onPageSetup({ ...pageSetup, header: event.target.value })}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-[11px]">{t('document.footer', 'Footer')}</Label>
              <Input
                value={pageSetup.footer}
                className="h-7 text-xs"
                onChange={(event) => onPageSetup({ ...pageSetup, footer: event.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pageSetup.pageNumbers}
                onChange={(event) =>
                  onPageSetup({ ...pageSetup, pageNumbers: event.target.checked })
                }
              />
              {t('document.pageNumbers', 'Page numbers')}
            </label>
            <p className="text-[11px] leading-snug opacity-60">
              {t(
                'document.pageSetupHint',
                'Page setup drives the Typst template for PDF export and the editor page shape.',
              )}
            </p>
          </div>
        ) : null}
      </div>
    </PanelSidebar>
  );
}
