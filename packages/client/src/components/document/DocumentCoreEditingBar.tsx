import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { autoFormatAsYouType } from '@/lib/document/auto-format-as-you-type';
import { SPECIAL_CHARACTERS, SQUIGGLE_STYLES } from '@/lib/document/core-editing';
import { detectSmartTags } from '@/lib/document/detect-smart-tags';
import { renderFormattingMarks } from '@/lib/document/render-formatting-marks';
import { wordCountWordRules } from '@/lib/document/word-count-word-rules';

/**
 * Core Editing bar (§23): insert special characters (soft hyphen,
 * non-breaking space/hyphen, zero-width), preview formatting marks,
 * run AutoFormat on the current line, list smart tags in the document
 * and show the Word-rule word count.
 */
export function DocumentCoreEditingBar({
  editor,
  onClose,
}: {
  editor: Editor;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [marks, setMarks] = useState(false);
  const text = editor.getText();
  const tags = useMemo(() => detectSmartTags(text), [text]);
  const words = useMemo(() => wordCountWordRules(text), [text]);

  const autoFormatLine = () => {
    const { from } = editor.state.selection;
    const lineStart = text.lastIndexOf('\n', Math.max(0, from - 2)) + 1;
    const line = text.slice(lineStart).split('\n')[0] ?? '';
    const result = autoFormatAsYouType(line);
    if (result.kind !== 'none' && result.text !== line) {
      editor.chain().focus().insertContent(result.text).run();
    }
  };

  return (
    <div className="flex max-h-96 flex-col gap-2 overflow-y-auto border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.coreEditing', 'Core editing')}</span>
        <span className="text-xs text-muted-foreground">
          {t('document.coreEditingWords', 'Words')}: {words}
        </span>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="h-7 cursor-pointer rounded border border-border px-2 text-xs"
          onClick={() => setMarks((value) => !value)}
        >
          {t('document.coreEditingMarks', 'Formatting marks')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="h-7 cursor-pointer rounded border border-border px-2 text-xs"
          onClick={autoFormatLine}
        >
          {t('document.coreEditingAutoFormat', 'AutoFormat line')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={t('document.coreEditingClose', 'Close core editing')}
          className="ms-auto cursor-pointer"
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {SPECIAL_CHARACTERS.map((special) => (
          <Button
            variant="outline"
            size="sm"
            key={special.id}
            type="button"
            aria-label={special.id}
            className="h-7 cursor-pointer rounded border border-border px-2 text-xs"
            onClick={() => editor.chain().focus().insertContent(special.char).run()}
          >
            {t(`document.coreEditingChar.${special.id}`, special.id)}
          </Button>
        ))}
      </div>
      {marks ? (
        <pre className="whitespace-pre-wrap text-xs text-muted-foreground">
          {renderFormattingMarks(text.slice(0, 2000))}
        </pre>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {t('document.coreEditingSquiggles', 'Proofing squiggles')}:{' '}
        {Object.entries(SQUIGGLE_STYLES)
          .map(([kind, style]) => `${kind} (${style.colour} ${style.style})`)
          .join(' · ')}
      </p>
      {tags.length ? (
        <p className="text-xs text-muted-foreground">
          {t('document.coreEditingSmartTags', 'Smart tags')}:{' '}
          {tags.map((tag) => `${tag.kind}: ${tag.text}`).join(' · ')}
        </p>
      ) : null}
    </div>
  );
}
