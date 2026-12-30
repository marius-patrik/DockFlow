import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import { BookTextIcon, LayersIcon, MessageSquareIcon, SettingsIcon } from 'lucide-animated';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelSidebar } from '@/components/panel-sidebar';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { handleRovingKeyDown } from '@/lib/accessibility/handle-roving-key-down';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import type { DocumentComment, PageSetup } from '@/lib/document';
import { headerFooterConfig } from '@/lib/document/header-footer-config';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import type { CapturedFormatting, DocumentStyle, DocumentStyleKind } from '@/lib/document/styles';
import { withHeaderFooter } from '@/lib/document/with-header-footer';
import type { OutlineEntry } from '@/lib/document-outline';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { DocumentPagePreview } from './DocumentPagePreview';
import { DocumentStylesPane } from './DocumentStylesPane';

/**
 * App sidebar for the Document panel (outline / comments / page setup),
 * styled like the main sidebar + PdfSidebar: shell-surface background,
 * tab row, accent hover rows.
 */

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
  onApplyStyle: (styleId: string, kind: DocumentStyleKind) => void;
  customStyles: DocumentStyle[];
  onCustomStylesChange: (styles: DocumentStyle[]) => void;
  capturedFormatting: CapturedFormatting | null;
  savedStyleSets: DocumentStyleSet[];
  activeStyleSetId: string | null;
  onStyleSetStateChange: (sets: DocumentStyleSet[], activeId: string | null) => void;
  onClearDirectFormatting: () => void;
  onClearStyleKeepingDirect: () => void;
  onInsertStyleSeparator: () => void;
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
  customStyles,
  onCustomStylesChange,
  capturedFormatting,
  savedStyleSets,
  activeStyleSetId,
  onStyleSetStateChange,
  onClearDirectFormatting,
  onClearStyleKeepingDirect,
  onInsertStyleSeparator,
}: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [commentSubmitted, setCommentSubmitted] = useState(false);
  const commentErrors = commentSubmitted
    ? collectFormErrors([
        {
          fieldId: 'document-new-comment',
          label: t('document.addComment', 'Comment'),
          message: draft.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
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
      <div
        className="flex shrink-0 items-center gap-0.5 p-2 pb-1"
        role="tablist"
        aria-label={t('a11y.documentSidebarTabs')}
        onKeyDown={(event) => handleRovingKeyDown(event, '[role="tab"]')}
      >
        {tabs.map(({ id, label, icon }) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? 'secondary' : 'ghost'}
            className="h-7 flex-1 px-1 text-xs"
            role="tab"
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => onTabChange(id)}
          >
            <HoverAnimatedIcon icon={icon} className="size-3.5" />
            <span className="truncate">{label}</span>
            {id === 'comments' && comments.filter((c) => !c.resolved).length > 0 ? (
              <span className="text-mini opacity-60">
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
              <Button
                variant="row"
                size="sm"
                key={`${entry.blockIndex}-${entry.text}`}
                type="button"
                className="flex w-full items-center rounded-md px-2 py-1 text-start text-xs hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
                style={{ paddingInlineStart: `${0.5 + (entry.level - 1) * 0.75}rem` }}
                onClick={() => onOutlineJump(entry)}
              >
                <span className="truncate">{entry.text}</span>
              </Button>
            ))
          )
        ) : null}

        {tab === 'styles' ? (
          <DocumentStylesPane
            customStyles={customStyles}
            onCustomStylesChange={onCustomStylesChange}
            stylesInUse={stylesInUse}
            currentStyleId={currentStyleId}
            onApplyStyle={onApplyStyle}
            captured={capturedFormatting}
            savedStyleSets={savedStyleSets}
            activeStyleSetId={activeStyleSetId}
            onStyleSetStateChange={onStyleSetStateChange}
            onClearDirectFormatting={onClearDirectFormatting}
            onClearStyleKeepingDirect={onClearStyleKeepingDirect}
            onInsertStyleSeparator={onInsertStyleSeparator}
          />
        ) : null}

        {tab === 'comments' ? (
          <div className="grid gap-2 p-1">
            {pendingQuote !== null ? (
              <div className="grid gap-1.5 rounded-md border border-border p-2">
                <span className="text-caption font-medium">
                  {t('document.newComment', 'New comment')}
                </span>
                {pendingQuote ? (
                  <blockquote className="border-s-2 border-border ps-2 text-caption italic opacity-70">
                    {pendingQuote.slice(0, 160)}
                  </blockquote>
                ) : null}
                <FormErrorSummary errors={commentErrors} />
                <Label htmlFor="document-new-comment" className="text-caption">
                  {t('document.addComment', 'Comment')}
                  <RequiredMark />
                </Label>
                <Textarea
                  id="document-new-comment"
                  value={draft}
                  autoFocus
                  rows={3}
                  placeholder={t('document.commentPlaceholder', 'Write a comment…')}
                  className="text-xs"
                  aria-required
                  aria-invalid={commentErrors.length > 0 || undefined}
                  aria-describedby={
                    commentErrors.length > 0 ? 'document-new-comment-error' : undefined
                  }
                  onChange={(event) => setDraft(event.target.value)}
                />
                {commentErrors[0] ? (
                  <p id="document-new-comment-error" className="text-xs text-destructive">
                    {commentErrors[0].message}
                  </p>
                ) : null}
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    className="h-7 flex-1 text-xs"
                    onClick={() => {
                      setCommentSubmitted(true);
                      if (!draft.trim()) {
                        focusFormField('document-new-comment');
                        return;
                      }
                      onAddComment(draft.trim());
                      setDraft('');
                      setCommentSubmitted(false);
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
                      setCommentSubmitted(false);
                      onCancelPendingComment();
                    }}
                  >
                    {t('document.cancel', 'Cancel')}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-caption opacity-60">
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
                  <Button
                    variant="outline"
                    size="default"
                    type="button"
                    className="border-s-2 border-border ps-2 text-start text-caption italic opacity-70 hover:opacity-100"
                    onClick={() => onCommentJump(comment)}
                  >
                    {comment.quote.slice(0, 160)}
                  </Button>
                ) : null}
                <p className="text-xs">{comment.text}</p>
                <div className="flex items-center gap-1 text-mini opacity-60">
                  <span className="truncate">
                    {comment.author || author} ·{' '}
                    {new Date(comment.createdAt).toLocaleDateString(getAccountLocale().locale, {
                      timeZone: getAccountLocale().timeZone,
                    })}
                  </span>
                  <span className="flex-1" />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="size-6 p-0"
                    aria-label={t('document.resolveComment', 'Resolve')}
                    onClick={() => onCommentResolve(comment.id)}
                  >
                    <Check className="size-(--icon-size-sm)" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="size-6 p-0"
                    aria-label={t('document.deleteComment', 'Delete comment')}
                    onClick={() => onCommentDelete(comment.id)}
                  >
                    <Trash2 className="size-(--icon-size-sm)" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'page' ? (
          <div className="grid gap-3 p-1.5">
            <DocumentPagePreview pageSetup={pageSetup} />
            <div className="grid gap-1">
              <Label className="text-caption">{t('document.paper', 'Paper size')}</Label>
              <select
                aria-label={t('document.paper')}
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
              <Label className="text-caption">
                {t('document.margins', 'Margins (cm)')}: {pageSetup.marginCm}
              </Label>
              <input
                aria-label={t('document.margins')}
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
              <Label className="text-caption">{t('document.font', 'Font')}</Label>
              <select
                aria-label={t('document.font')}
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
              <Label className="text-caption">
                {t('document.fontSize', 'Font size (pt)')}: {pageSetup.fontSizePt}
              </Label>
              <input
                aria-label={t('document.fontSize')}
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
              <Label className="text-caption">{t('document.header', 'Header')}</Label>
              <Input
                aria-label={t('document.header')}
                value={pageSetup.header}
                className="h-7 text-xs"
                onChange={(event) => {
                  const config = headerFooterConfig(pageSetup);
                  onPageSetup(
                    withHeaderFooter(pageSetup, {
                      ...config,
                      header: { ...config.header, center: event.target.value },
                    }),
                  );
                }}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-caption">{t('document.footer', 'Footer')}</Label>
              <Input
                aria-label={t('document.footer')}
                value={pageSetup.footer}
                className="h-7 text-xs"
                onChange={(event) => {
                  const config = headerFooterConfig(pageSetup);
                  onPageSetup(
                    withHeaderFooter(pageSetup, {
                      ...config,
                      footer: { ...config.footer, center: event.target.value },
                    }),
                  );
                }}
              />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pageSetup.pageNumbers}
                onChange={(event) => {
                  const config = headerFooterConfig(pageSetup);
                  onPageSetup(
                    withHeaderFooter(pageSetup, {
                      ...config,
                      pageNumber: { ...config.pageNumber, enabled: event.target.checked },
                    }),
                  );
                }}
              />
              {t('document.pageNumbers', 'Page numbers')}
            </label>
            <p className="text-caption leading-ui opacity-60">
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
