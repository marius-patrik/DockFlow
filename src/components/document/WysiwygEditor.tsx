import { CharacterCount } from '@tiptap/extension-character-count';
import { Highlight } from '@tiptap/extension-highlight';
import { Image } from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { TextAlign } from '@tiptap/extension-text-align';
import { Typography } from '@tiptap/extension-typography';
import { type Editor, EditorContent, useEditor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  ChevronDownIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  MessageSquareIcon,
  RedoIcon,
  SearchIcon,
  UnderlineIcon,
  UndoIcon,
  XIcon,
} from 'lucide-animated';
import {
  AlignJustify,
  Code,
  Highlighter,
  ImagePlus,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Table as TableIcon,
} from 'lucide-react';
import { type ComponentType, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PageSetup } from '@/lib/document';
import './document.css';

/**
 * Tiptap WYSIWYG editor: formatting bar (editor chrome, like the PDF
 * viewer's page bar — shell menus/actions also carry these via toolbar
 * contributions in DocumentPanel), page-styled surface driven by page
 * setup, find/replace, character/word count.
 *
 * Static lucide-react icons only where lucide-animated 1.0.5 has no
 * equivalent (Strikethrough, headings, lists variants, Table, Image,
 * Quote, Code, Highlighter, AlignJustify, Minus).
 */

export interface WysiwygApi {
  editor: Editor;
  findNext: (query: string) => boolean;
  selectQuote: (quote: string) => boolean;
  scrollToBlock: (blockIndex: number) => void;
}

interface Props {
  initialDoc: unknown;
  pageSetup: PageSetup;
  /** Increment to open the find bar (Cmd+F / omnibar). */
  findSignal: number;
  onChange: (doc: unknown, html: string) => void;
  onReady: (api: WysiwygApi | null) => void;
  onAddComment: (quote: string) => void;
  onCounts: (words: number, characters: number) => void;
}

const PAPER_WIDTH_CM: Record<PageSetup['paper'], number> = {
  a4: 21,
  'us-letter': 21.6,
  a5: 14.8,
  a3: 29.7,
};

function findInEditor(editor: Editor, query: string, fromSelectionEnd = true): boolean {
  if (!query) return false;
  const needle = query.toLowerCase();
  const { doc, selection } = editor.state;
  const start = fromSelectionEnd ? selection.to : 0;
  let found: { from: number; to: number } | null = null;
  let first: { from: number; to: number } | null = null;
  doc.descendants((node, pos) => {
    if (found || !node.isText || !node.text) return !found;
    const haystack = node.text.toLowerCase();
    let at = haystack.indexOf(needle);
    while (at !== -1) {
      const range = { from: pos + at, to: pos + at + needle.length };
      if (!first) first = range;
      if (range.from >= start) {
        found = range;
        return false;
      }
      at = haystack.indexOf(needle, at + 1);
    }
    return true;
  });
  const target = found ?? first;
  if (!target) return false;
  editor.chain().focus().setTextSelection(target).scrollIntoView().run();
  return true;
}

export function WysiwygEditor({
  initialDoc,
  pageSetup,
  findSignal,
  onChange,
  onReady,
  onAddComment,
  onCounts,
}: Props) {
  const { t } = useTranslation();
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findMiss, setFindMiss] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const callbacks = useRef({ onChange, onCounts });
  callbacks.current = { onChange, onCounts };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: { openOnClick: false, autolink: true },
      }),
      Highlight,
      Image.configure({ allowBase64: true }),
      TableKit.configure({ table: { resizable: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Typography,
      CharacterCount,
    ],
    content: (initialDoc as never) ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    editorProps: {
      // Paste images/files straight into the document (data URLs; the
      // Image extension allows base64). Rich HTML/text paste keeps
      // Tiptap's default handling.
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((file) =>
          file.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        for (const file of files) {
          const reader = new FileReader();
          reader.onload = () => {
            const src = String(reader.result);
            view.dispatch(
              view.state.tr.replaceSelectionWith(
                view.state.schema.nodes.image.create({ src, alt: file.name }),
              ),
            );
          };
          reader.readAsDataURL(file);
        }
        return true;
      },
    },
    onUpdate: ({ editor: current }) => {
      callbacks.current.onChange(current.getJSON(), current.getHTML());
      const storage = current.storage.characterCount as
        | { words: () => number; characters: () => number }
        | undefined;
      if (storage) callbacks.current.onCounts(storage.words(), storage.characters());
    },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: register once per editor instance; onReady identity is not a dependency
  useEffect(() => {
    if (!editor) return;
    const storage = editor.storage.characterCount as
      | { words: () => number; characters: () => number }
      | undefined;
    if (storage) callbacks.current.onCounts(storage.words(), storage.characters());
    onReady({
      editor,
      findNext: (query) => findInEditor(editor, query),
      selectQuote: (quote) => findInEditor(editor, quote, false),
      scrollToBlock: (blockIndex) => {
        let index = 0;
        let targetPos: number | null = null;
        editor.state.doc.forEach((node, offset) => {
          if (index === blockIndex) targetPos = offset + 1;
          index += 1;
          void node;
        });
        if (targetPos !== null) {
          editor.chain().focus().setTextSelection(targetPos).scrollIntoView().run();
        }
      },
    });
    return () => onReady(null);
  }, [editor]);

  useEffect(() => {
    if (findSignal > 0) setFindOpen(true);
  }, [findSignal]);

  const runFind = useCallback(
    (query: string) => {
      if (!editor) return;
      setFindMiss(query.trim() !== '' && !findInEditor(editor, query));
    },
    [editor],
  );

  const replaceOne = useCallback(() => {
    if (!editor || !findQuery) return;
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to);
    if (selected.toLowerCase() === findQuery.toLowerCase()) {
      editor.chain().focus().insertContentAt({ from, to }, replaceQuery).run();
    }
    runFind(findQuery);
  }, [editor, findQuery, replaceQuery, runFind]);

  const replaceAll = useCallback(() => {
    if (!editor || !findQuery) return;
    const needle = findQuery.toLowerCase();
    const ranges: Array<{ from: number; to: number }> = [];
    editor.state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return true;
      const haystack = node.text.toLowerCase();
      let at = haystack.indexOf(needle);
      while (at !== -1) {
        ranges.push({ from: pos + at, to: pos + at + needle.length });
        at = haystack.indexOf(needle, at + Math.max(1, needle.length));
      }
      return true;
    });
    // Replace back-to-front so earlier positions stay valid.
    let chain = editor.chain().focus();
    for (const range of [...ranges].reverse()) {
      chain = chain.insertContentAt(range, replaceQuery);
    }
    chain.run();
    setFindMiss(ranges.length === 0);
  }, [editor, findQuery, replaceQuery]);

  if (!editor) return null;

  const tool = (
    label: string,
    active: boolean,
    onClick: () => void,
    icon: React.ReactNode,
    shortcut?: string,
  ) => (
    <Tip key={label} content={label} shortcut={shortcut}>
      <Button
        size="sm"
        variant={active ? 'secondary' : 'ghost'}
        className="size-7 p-0"
        aria-label={label}
        aria-pressed={active}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClick}
      >
        {icon}
      </Button>
    </Tip>
  );
  const animated = (icon: Parameters<typeof HoverAnimatedIcon>[0]['icon']) => (
    <HoverAnimatedIcon icon={icon} size={15} />
  );
  const staticIcon = (Icon: ComponentType<{ className?: string }>) => (
    <Icon className="size-[15px]" />
  );
  const chain = () => editor.chain().focus();
  const headingLevel = [1, 2, 3, 4, 5, 6].find((level) => editor.isActive('heading', { level }));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Formatting bar */}
      <div className="flex h-9 shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-(--shell-background) px-2 text-(--shell-foreground)">
        <select
          aria-label={t('document.style', 'Paragraph style')}
          className="h-7 rounded-md border border-input bg-transparent px-1 text-xs"
          value={
            headingLevel
              ? `h${headingLevel}`
              : editor.isActive('blockquote')
                ? 'quote'
                : editor.isActive('codeBlock')
                  ? 'code'
                  : 'p'
          }
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'p') chain().setParagraph().run();
            else if (value === 'quote') chain().toggleBlockquote().run();
            else if (value === 'code') chain().toggleCodeBlock().run();
            else
              chain()
                .toggleHeading({ level: Number(value.slice(1)) as 1 })
                .run();
          }}
        >
          <option value="p">{t('document.paragraph', 'Paragraph')}</option>
          {[1, 2, 3, 4, 5, 6].map((level) => (
            <option key={level} value={`h${level}`}>
              {t('document.heading', { level, defaultValue: `Heading ${level}` })}
            </option>
          ))}
          <option value="quote">{t('document.quote', 'Quote')}</option>
          <option value="code">{t('document.codeBlock', 'Code block')}</option>
        </select>
        <span className="mx-1 h-4 w-px bg-border" />
        {tool(
          t('document.bold', 'Bold'),
          editor.isActive('bold'),
          () => chain().toggleBold().run(),
          animated(BoldIcon),
          '⌘B',
        )}
        {tool(
          t('document.italic', 'Italic'),
          editor.isActive('italic'),
          () => chain().toggleItalic().run(),
          animated(ItalicIcon),
          '⌘I',
        )}
        {tool(
          t('document.underline', 'Underline'),
          editor.isActive('underline'),
          () => chain().toggleUnderline().run(),
          animated(UnderlineIcon),
          '⌘U',
        )}
        {tool(
          t('document.strike', 'Strikethrough'),
          editor.isActive('strike'),
          () => chain().toggleStrike().run(),
          staticIcon(Strikethrough),
        )}
        {tool(
          t('document.highlight', 'Highlight'),
          editor.isActive('highlight'),
          () => chain().toggleHighlight().run(),
          staticIcon(Highlighter),
        )}
        {tool(
          t('document.code', 'Inline code'),
          editor.isActive('code'),
          () => chain().toggleCode().run(),
          staticIcon(Code),
        )}
        <span className="mx-1 h-4 w-px bg-border" />
        {tool(
          t('document.bulletList', 'Bullet list'),
          editor.isActive('bulletList'),
          () => chain().toggleBulletList().run(),
          animated(ListIcon),
        )}
        {tool(
          t('document.orderedList', 'Numbered list'),
          editor.isActive('orderedList'),
          () => chain().toggleOrderedList().run(),
          staticIcon(ListOrdered),
        )}
        {tool(
          t('document.taskList', 'Task list'),
          editor.isActive('taskList'),
          () => chain().toggleTaskList().run(),
          staticIcon(ListChecks),
        )}
        {tool(
          t('document.quote', 'Quote'),
          editor.isActive('blockquote'),
          () => chain().toggleBlockquote().run(),
          staticIcon(Quote),
        )}
        <span className="mx-1 h-4 w-px bg-border" />
        {tool(
          t('document.alignLeft', 'Align left'),
          editor.isActive({ textAlign: 'left' }),
          () => chain().setTextAlign('left').run(),
          animated(AlignLeftIcon),
        )}
        {tool(
          t('document.alignCenter', 'Align centre'),
          editor.isActive({ textAlign: 'center' }),
          () => chain().setTextAlign('center').run(),
          animated(AlignCenterIcon),
        )}
        {tool(
          t('document.alignRight', 'Align right'),
          editor.isActive({ textAlign: 'right' }),
          () => chain().setTextAlign('right').run(),
          animated(AlignRightIcon),
        )}
        {tool(
          t('document.alignJustify', 'Justify'),
          editor.isActive({ textAlign: 'justify' }),
          () => chain().setTextAlign('justify').run(),
          staticIcon(AlignJustify),
        )}
        <span className="mx-1 h-4 w-px bg-border" />
        {tool(
          t('document.link', 'Link'),
          editor.isActive('link'),
          () => {
            setLinkUrl(String(editor.getAttributes('link').href ?? ''));
            setLinkOpen((open) => !open);
          },
          animated(LinkIcon),
          '⌘K',
        )}
        {tool(
          t('document.image', 'Insert image'),
          false,
          () => imageInputRef.current?.click(),
          staticIcon(ImagePlus),
        )}
        {tool(
          t('document.table', 'Insert table'),
          editor.isActive('table'),
          () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
          staticIcon(TableIcon),
        )}
        {tool(
          t('document.horizontalRule', 'Horizontal rule'),
          false,
          () => chain().setHorizontalRule().run(),
          staticIcon(Minus),
        )}
        {tool(
          t('document.comment', 'Add comment'),
          false,
          () => {
            const { from, to } = editor.state.selection;
            onAddComment(editor.state.doc.textBetween(from, to, ' '));
          },
          animated(MessageSquareIcon),
        )}
        <span className="mx-1 h-4 w-px bg-border" />
        {tool(
          t('document.undo', 'Undo'),
          false,
          () => chain().undo().run(),
          animated(UndoIcon),
          '⌘Z',
        )}
        {tool(
          t('document.redo', 'Redo'),
          false,
          () => chain().redo().run(),
          animated(RedoIcon),
          '⇧⌘Z',
        )}
        {tool(
          t('document.find', 'Find & replace'),
          findOpen,
          () => setFindOpen((open) => !open),
          animated(SearchIcon),
          '⌘F',
        )}
        <span className="flex-1" />
        {editor.isActive('table') ? (
          <span className="flex items-center gap-1 text-[11px]">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-[11px]"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chain().addRowAfter().run()}
            >
              {t('document.addRow', '+ Row')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-[11px]"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chain().addColumnAfter().run()}
            >
              {t('document.addColumn', '+ Column')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-[11px]"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chain().deleteRow().run()}
            >
              {t('document.deleteRow', '− Row')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-[11px]"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chain().deleteColumn().run()}
            >
              {t('document.deleteColumn', '− Column')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-[11px]"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chain().deleteTable().run()}
            >
              {t('document.deleteTable', 'Delete table')}
            </Button>
          </span>
        ) : null}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () =>
              chain()
                .setImage({ src: String(reader.result), alt: file.name })
                .run();
            reader.readAsDataURL(file);
          }}
        />
      </div>
      {linkOpen ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2">
          <Input
            value={linkUrl}
            autoFocus
            placeholder="https://…"
            className="h-7 max-w-80 text-xs"
            onChange={(event) => setLinkUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                if (linkUrl.trim()) {
                  chain().extendMarkRange('link').setLink({ href: linkUrl.trim() }).run();
                } else {
                  chain().extendMarkRange('link').unsetLink().run();
                }
                setLinkOpen(false);
              }
              if (event.key === 'Escape') setLinkOpen(false);
            }}
          />
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              if (linkUrl.trim())
                chain().extendMarkRange('link').setLink({ href: linkUrl.trim() }).run();
              else chain().extendMarkRange('link').unsetLink().run();
              setLinkOpen(false);
            }}
          >
            {t('document.apply', 'Apply')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => {
              chain().extendMarkRange('link').unsetLink().run();
              setLinkOpen(false);
            }}
          >
            {t('document.removeLink', 'Remove link')}
          </Button>
        </div>
      ) : null}
      {findOpen ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2">
          <Input
            value={findQuery}
            autoFocus
            placeholder={t('document.findPlaceholder', 'Find…')}
            className={`h-7 max-w-56 text-xs ${findMiss ? 'border-destructive' : ''}`}
            onChange={(event) => {
              setFindQuery(event.target.value);
              setFindMiss(false);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') runFind(findQuery);
              if (event.key === 'Escape') setFindOpen(false);
            }}
          />
          <Input
            value={replaceQuery}
            placeholder={t('document.replacePlaceholder', 'Replace with…')}
            className="h-7 max-w-56 text-xs"
            onChange={(event) => setReplaceQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') replaceOne();
              if (event.key === 'Escape') setFindOpen(false);
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.findNext', 'Find next')}
            onClick={() => runFind(findQuery)}
          >
            <HoverAnimatedIcon icon={ChevronDownIcon} size={15} />
          </Button>
          <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={replaceOne}>
            {t('document.replace', 'Replace')}
          </Button>
          <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={replaceAll}>
            {t('document.replaceAll', 'Replace all')}
          </Button>
          {findMiss ? (
            <span className="text-xs text-destructive">
              {t('document.noResults', 'No results')}
            </span>
          ) : null}
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setFindOpen(false)}
          >
            <HoverAnimatedIcon icon={XIcon} size={15} />
          </Button>
        </div>
      ) : null}
      {/* Page surface */}
      <div className="min-h-0 flex-1 overflow-auto bg-muted/40 px-6 py-6">
        <div
          className="dockflow-doc-page dockflow-doc-editor mx-auto rounded-sm"
          style={{
            width: `min(100%, ${PAPER_WIDTH_CM[pageSetup.paper]}cm)`,
            padding: `${pageSetup.marginCm}cm`,
            fontFamily: pageSetup.fontFamily,
            fontSize: `${pageSetup.fontSizePt}pt`,
          }}
        >
          {pageSetup.header ? (
            <div className="mb-6 text-center text-[0.85em] opacity-60">{pageSetup.header}</div>
          ) : null}
          <EditorContent editor={editor} />
          {pageSetup.footer || pageSetup.pageNumbers ? (
            <div className="mt-6 text-center text-[0.85em] opacity-60">
              {[pageSetup.footer, pageSetup.pageNumbers ? '1' : ''].filter(Boolean).join(' · ')}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
