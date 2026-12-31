import { HoverAnimatedIcon } from '@dockflow/lib/components/document/pdf/animated-icon';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { applyCoverProperties } from '@dockflow/lib/document/apply-cover-properties';
import { blankPageBlocks } from '@dockflow/lib/document/blank-page-blocks';
import { buildCoverPage } from '@dockflow/lib/document/build-cover-page';
import { coverPageRange } from '@dockflow/lib/document/cover-page-range';
import { coverPropertiesFromBlocks } from '@dockflow/lib/document/cover-properties-from-blocks';
import {
  COVER_TEMPLATES,
  type CoverBlock,
  type CoverProperties,
  type CoverTemplateId,
} from '@dockflow/lib/document/insert-pages';
import { normalizeCoverProperties } from '@dockflow/lib/document/normalize-cover-properties';
import { removeCoverPage } from '@dockflow/lib/document/remove-cover-page';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Transient Insert bar (find/editing-bar pattern, no in-panel toolbar):
 * Insert > Pages — cover page gallery + building-block properties
 * (title/subtitle/author/date/company), remove cover page, blank page
 * and page break. Engine: packages/client/src/lib/document/insert-pages.ts; contract
 * .agents/requirements/document-insert-pages.md.
 */

function topBlocks(editor: Editor): CoverBlock[] {
  return (editor.getJSON().content ?? []) as CoverBlock[];
}

/** Replace the whole top-level block list in one undoable transaction. */
function replaceTopBlocks(editor: Editor, blocks: CoverBlock[]) {
  const doc = editor.state.schema.nodeFromJSON({ type: 'doc', content: blocks });
  const tr = editor.state.tr.replaceWith(0, editor.state.doc.content.size, doc.content);
  editor.view.dispatch(tr);
  editor.commands.focus();
}

/** Word page break: split at the cursor, new block starts a fresh page. */
export function insertPageBreak(editor: Editor): boolean {
  if (editor.isActive('table') || editor.isActive('codeBlock')) return false;
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  return editor
    .chain()
    .focus()
    .splitBlock()
    .updateAttributes(type, { pageBreakBefore: true })
    .run();
}

/** Word blank page at the cursor (break, empty paragraph, break). */
export function insertBlankPage(editor: Editor): boolean {
  if (editor.isActive('table') || editor.isActive('codeBlock')) return false;
  const { from } = editor.state.selection;
  return editor
    .chain()
    .focus()
    .insertContentAt(from, blankPageBlocks() as never)
    .run();
}

function todayLabel(locale: string): string {
  return new Date().toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function DocumentInsertBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [initial] = useState(() =>
    coverPropertiesFromBlocks(topBlocks(editor), todayLabel(i18n.language)),
  );
  const [templateId, setTemplateId] = useState<CoverTemplateId>(initial?.templateId ?? 'classic');
  const [fields, setFields] = useState<CoverProperties>(
    initial?.properties ?? normalizeCoverProperties({}, todayLabel(i18n.language)),
  );
  const [hasCover, setHasCover] = useState(() => coverPageRange(topBlocks(editor)) !== null);

  const setField = (field: keyof CoverProperties) => (value: string) =>
    setFields((current) => ({ ...current, [field]: value }));

  const insertCover = () => {
    const properties = normalizeCoverProperties(fields, todayLabel(i18n.language));
    const body = removeCoverPage(topBlocks(editor));
    replaceTopBlocks(editor, [...buildCoverPage(templateId, properties), ...body]);
    setFields(properties);
    setHasCover(true);
  };

  const updateFields = () => {
    const properties = normalizeCoverProperties(fields, todayLabel(i18n.language));
    replaceTopBlocks(editor, applyCoverProperties(topBlocks(editor), properties));
    setFields(properties);
  };

  const removeCover = () => {
    replaceTopBlocks(editor, removeCoverPage(topBlocks(editor)));
    setHasCover(false);
  };

  const fieldRows: Array<[keyof CoverProperties, string]> = [
    ['title', t('document.coverTitle', 'Title')],
    ['subtitle', t('document.coverSubtitle', 'Subtitle')],
    ['author', t('document.coverAuthor', 'Author')],
    ['company', t('document.coverCompany', 'Company')],
    ['date', t('document.coverDate', 'Date')],
  ];

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-medium">{t('document.coverPage', 'Cover page')}</span>
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1 text-xs"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>
      <div
        className="flex flex-wrap gap-1"
        role="listbox"
        aria-label={t('document.coverPage', 'Cover page')}
      >
        {COVER_TEMPLATES.map((template) => (
          <Button
            variant="secondary"
            size="sm"
            key={template.id}
            type="button"
            role="option"
            aria-selected={templateId === template.id}
            data-highlight-active={templateId === template.id || undefined}
            className={`flex w-24 cursor-pointer flex-col gap-1 rounded-md border px-2 py-2 text-xs ${
              templateId === template.id ? 'border-ring' : 'border-border hover:bg-accent/50'
            } ${template.align === 'center' ? 'items-center text-center' : 'items-start text-start'}`}
            onClick={() => setTemplateId(template.id)}
          >
            <span
              className="block h-0.5 w-8 rounded"
              style={{ background: template.accent }}
              aria-hidden
            />
            <span className="font-semibold" style={{ color: template.accent }}>
              {t(`document.coverTemplate.${template.id}`, template.id)}
            </span>
            <span className="text-muted-foreground">
              {t('document.coverTemplateSample', 'Title · Author · Date')}
            </span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {fieldRows.map(([field, label]) => (
          <label
            key={field}
            htmlFor={`cover-field-${field}`}
            className="flex flex-col gap-0.5 text-xs"
          >
            <span className="text-muted-foreground">{label}</span>
            <Input
              id={`cover-field-${field}`}
              value={fields[field]}
              aria-label={label}
              className="h-7 w-44 text-xs"
              onChange={(event) => setField(field)(event.target.value)}
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" className="h-7 text-xs" onClick={insertCover}>
          {hasCover
            ? t('document.coverReplace', 'Replace cover page')
            : t('document.coverInsert', 'Insert cover page')}
        </Button>
        {hasCover ? (
          <>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={updateFields}>
              {t('document.coverUpdateFields', 'Update fields')}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={removeCover}>
              {t('document.coverRemove', 'Remove cover page')}
            </Button>
          </>
        ) : null}
        <span
          className="mx-1 h-4 w-(--menu-separator-height) shrink-0 self-center bg-(--menu-separator-color)"
          aria-hidden
        />
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => insertBlankPage(editor)}
        >
          {t('document.blankPage', 'Blank page')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => insertPageBreak(editor)}
        >
          {t('document.pageBreak', 'Page break')} (Ctrl+Enter)
        </Button>
      </div>
    </div>
  );
}
