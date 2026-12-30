/** Extracted from WysiwygEditor (god-file split); behaviour unchanged. */

import { visibleStyles } from '@dockflow/plugin-document/functions/style-sets/visible-styles';
import { type DocumentStyle, documentStyle } from '@dockflow/plugin-document/functions/styles';
import type { Editor } from '@tiptap/react';
import type { ToolbarAction } from '@/lib/toolbar';

interface BuildWysiwygStyleActionOptions {
  editor: Editor;
  t: import('i18next').TFunction<'translation', undefined>;
  catalogue: DocumentStyle[];
  currentStyleId: string;
  stylesInUseSet: ReadonlySet<string>;
  currentCharacterStyleId: string | null;
  applyParagraphStyle: (styleId: string) => void;
  applyCharacterStyle: (styleId: string | null) => void;
  clearStyle: () => void;
  clearDirectFormatting: () => void;
  clearStyleKeepingDirect: () => void;
  insertStyleSeparator: () => void;
  selectStyleInstances: () => void;
}

export function buildWysiwygStyleAction({
  editor,
  t,
  catalogue,
  currentStyleId,
  stylesInUseSet,
  currentCharacterStyleId,
  applyParagraphStyle,
  applyCharacterStyle,
  clearStyle,
  clearDirectFormatting,
  clearStyleKeepingDirect,
  insertStyleSeparator,
  selectStyleInstances,
}: BuildWysiwygStyleActionOptions): ToolbarAction {
  const chain = () => editor.chain().focus();
  const styleLabel = editor.isActive('codeBlock')
    ? t('document.codeBlock', 'Code block')
    : (documentStyle(currentStyleId, catalogue)?.name ?? t('document.paragraph', 'Paragraph'));
  const styleShortcuts: Record<string, string> = {
    'heading-1': '⌃⌥1',
    'heading-2': '⌃⌥2',
    'heading-3': '⌃⌥3',
    normal: '⌃⇧N',
  };
  return {
    id: 'document.style',
    label: `${t('document.style', 'Style')}: ${styleLabel}`,
    submenu: [
      // Quick Styles gallery: paragraph styles first, then
      // character styles, then style commands.
      ...visibleStyles(catalogue, 'gallery', stylesInUseSet)
        .filter((style) => style.kind === 'paragraph')
        .map((style) => ({
          id: `document.style.${style.id}`,
          label: style.name,
          shortcut: style.shortcut ?? styleShortcuts[style.id],
          checked:
            currentStyleId === style.id &&
            !editor.isActive('blockquote') &&
            !editor.isActive('codeBlock'),
          onSelect: () => applyParagraphStyle(style.id),
        })),
      {
        id: 'document.style.blockquote',
        label: t('document.blockQuote', 'Block quote'),
        separatorBefore: true,
        checked: editor.isActive('blockquote'),
        onSelect: () => chain().toggleBlockquote().run(),
      },
      {
        id: 'document.style.code',
        label: t('document.codeBlock', 'Code block'),
        checked: editor.isActive('codeBlock'),
        onSelect: () => chain().toggleCodeBlock().run(),
      },
      ...visibleStyles(catalogue, 'gallery', stylesInUseSet)
        .filter((style) => style.kind === 'character')
        .map((style, index) => ({
          id: `document.character-style.${style.id}`,
          label: `${t('document.characterStyle', 'Character')}: ${style.name}`,
          separatorBefore: index === 0,
          checked: currentCharacterStyleId === style.id,
          onSelect: () => applyCharacterStyle(style.id),
        })),
      {
        id: 'document.character-style.none',
        label: t('document.noCharacterStyle', 'No character style'),
        checked: currentCharacterStyleId === null,
        onSelect: () => applyCharacterStyle(null),
      },
      {
        id: 'document.style.clear',
        label: t('document.clearStyle', 'Clear style (Normal reset)'),
        separatorBefore: true,
        onSelect: () => clearStyle(),
      },
      {
        id: 'document.style.clear-direct',
        label: t('document.clearDirectFormatting', 'Clear direct formatting (keep style)'),
        onSelect: () => clearDirectFormatting(),
      },
      {
        id: 'document.style.clear-keep-direct',
        label: t('document.clearStyleKeepDirect', 'Clear style (keep direct formatting)'),
        onSelect: () => clearStyleKeepingDirect(),
      },
      {
        id: 'document.style.separator',
        label: t('document.styleSeparator', 'Style separator'),
        shortcut: '⌃⌥⏎',
        onSelect: () => insertStyleSeparator(),
      },
      {
        id: 'document.style.select-instances',
        label: t('document.selectStyleInstances', 'Select all instances of this style'),
        onSelect: () => selectStyleInstances(),
      },
    ],
  };
}
