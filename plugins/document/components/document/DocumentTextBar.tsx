import { handleRovingKeyDown } from '@dockflow/lib/accessibility/handle-roving-key-down';
import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { NodeSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { handleRovingKeyDown } from '@/lib/accessibility/handle-roving-key-down';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import {
  applyTextBoxGallery,
  BUILDING_BLOCKS,
  type BuildingBlock,
  type BuildingBlockCategory,
  type DocumentTextObject,
  dropCapAttrs,
  flowLinkedText,
  normalizeBuildingBlock,
  normalizeDropCap,
  normalizeTextObject,
  searchBuildingBlocks,
  textObjectSvg,
} from '../../functions/insert-text';
import { HoverAnimatedIcon } from '../pdf/animated-icon';
import { DocumentTextBarGalleries } from './DocumentTextBarGalleries';
import { DocumentTextBarObjects } from './DocumentTextBarObjects';

/**
 * Transient Insert > Text bar (insert-bar pattern, no in-panel
 * toolbar): text box gallery + draw, formatting + linked boxes,
 * Quick Parts / Building Blocks Organizer, WordArt, drop cap,
 * signature line, date & time, embedded objects, horizontal line.
 * Engine: packages/client/src/lib/document/insert-text.ts; contract
 * .agents/requirements/document-insert-text.md.
 */

export type DocumentTextTab =
  'textbox' | 'quickparts' | 'wordart' | 'dropcap' | 'signature' | 'datetime' | 'object';

const BLOCKS_STORAGE_KEY = 'dockflow-document-building-blocks';

function loadUserBlocks(): BuildingBlock[] {
  try {
    const raw = JSON.parse(readScopedMirror(BLOCKS_STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.map(normalizeBuildingBlock).filter((b) => !b.builtIn) : [];
  } catch (error) {
    ignoreCaughtError(
      'read document building blocks',
      error,
      'unreadable building blocks read as empty',
    );
    return [];
  }
}

export interface LocatedObject {
  pos: number;
  object: DocumentTextObject;
}

function allObjects(editor: Editor): LocatedObject[] {
  const found: LocatedObject[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'documentTextBox') {
      found.push({ pos, object: normalizeTextObject(node.attrs.object) });
    }
    return true;
  });
  return found;
}

function selectedObject(editor: Editor): DocumentTextObject | null {
  if (!editor.isActive('documentTextBox')) return null;
  return normalizeTextObject(editor.getAttributes('documentTextBox').object);
}

export function DocumentTextBar({
  editor,
  initialTab,
  documentTitle,
  onClose,
}: {
  editor: Editor;
  initialTab: DocumentTextTab;
  documentTitle?: string | undefined;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<DocumentTextTab>(initialTab);
  const [drawArmed, setDrawArmed] = useState(false);
  const [wordArtText, setWordArtText] = useState('WordArt');
  const [blockQuery, setBlockQuery] = useState('');
  const [blockCategory, setBlockCategory] = useState<BuildingBlockCategory | 'all'>('all');
  const [userBlocks, setUserBlocks] = useState<BuildingBlock[]>(loadUserBlocks);
  const [blockName, setBlockName] = useState('');
  const [editingBlock, setEditingBlock] = useState<BuildingBlock | null>(null);
  const [dateFormat, setDateFormat] = useState<string>('date-long');
  const [dateLocale, setDateLocale] = useState(
    i18n.language?.startsWith('cs') ? 'cs-CZ' : i18n.language?.startsWith('sk') ? 'sk-SK' : 'en-GB',
  );
  const [dateUpdate, setDateUpdate] = useState(false);
  const [objectType, setObjectType] = useState('document');
  const [signName, setSignName] = useState('');
  const [linkTarget, setLinkTarget] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((tick) => tick + 1);
    editor.on('selectionUpdate', bump);
    editor.on('transaction', bump);
    return () => {
      editor.off('selectionUpdate', bump);
      editor.off('transaction', bump);
    };
  }, [editor]);

  useEffect(() => {
    try {
      writeScopedMirror(BLOCKS_STORAGE_KEY, JSON.stringify(userBlocks));
    } catch {
      // storage unavailable; blocks stay session-local
    }
  }, [userBlocks]);

  const object = selectedObject(editor);
  const located = allObjects(editor);

  const insertObject = (next: DocumentTextObject) => {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'documentTextBox', attrs: { object: next } } as never)
      .run();
  };

  const patch = (partial: Partial<DocumentTextObject>) => {
    if (!object) return;
    editor
      .chain()
      .focus()
      .updateAttributes('documentTextBox', {
        object: normalizeTextObject({ ...object, ...partial }),
      })
      .run();
  };

  const replaceObjects = (next: DocumentTextObject[]) => {
    const byId = new Map(next.map((item) => [item.id, item]));
    const tr = editor.state.tr;
    for (const entry of located) {
      const replacement = byId.get(entry.object.id);
      if (replacement && JSON.stringify(replacement) !== JSON.stringify(entry.object)) {
        tr.setNodeMarkup(entry.pos, undefined, { object: replacement });
      }
    }
    if (tr.docChanged) editor.view.dispatch(tr);
  };

  const jumpTo = (id: string | null) => {
    if (!id) return;
    const target = located.find((entry) => entry.object.id === id);
    if (!target) return;
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, target.pos)),
    );
    editor.view.focus();
  };

  // Draw text box: drag on the page surface sizes the box.
  useEffect(() => {
    if (!drawArmed) return;
    const dom = editor.view.dom as HTMLElement;
    const previousCursor = dom.style.cursor;
    dom.style.cursor = 'crosshair';
    let start: { x: number; y: number } | null = null;
    const onDown = (event: MouseEvent) => {
      start = { x: event.clientX, y: event.clientY };
    };
    const onUp = (event: MouseEvent) => {
      if (!start) return;
      const pxPerCm = 96 / 2.54;
      const widthCm = Math.max(1, Math.abs(event.clientX - start.x) / pxPerCm);
      const heightCm = Math.max(0.8, Math.abs(event.clientY - start.y) / pxPerCm);
      start = null;
      setDrawArmed(false);
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'documentTextBox',
          attrs: {
            object: normalizeTextObject({
              ...applyTextBoxGallery('simple'),
              widthCm: Number(widthCm.toFixed(1)),
              heightCm: Number(heightCm.toFixed(1)),
            }),
          },
        } as never)
        .run();
    };
    dom.addEventListener('mousedown', onDown);
    dom.addEventListener('mouseup', onUp);
    return () => {
      dom.style.cursor = previousCursor;
      dom.removeEventListener('mousedown', onDown);
      dom.removeEventListener('mouseup', onUp);
    };
  }, [drawArmed, editor]);

  const numberField = (
    id: string,
    label: string,
    value: number,
    step: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        step={step}
        min={min}
        max={max}
        className="h-7 w-16 text-xs"
        value={value}
        onChange={onChange}
      />
    </label>
  );

  const selectField = (
    id: string,
    label: string,
    value: string,
    options: readonly string[],
    onChange: (value: string) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <select
        id={id}
        className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {t(`document.textOption.${option}`, option)}
          </option>
        ))}
      </select>
    </label>
  );

  const colourField = (field: 'fill' | 'gradientTo' | 'outline' | 'textColour', label: string) =>
    object ? (
      <label
        key={field}
        htmlFor={`document-text-${field}`}
        className="flex items-center gap-1 text-xs text-muted-foreground"
      >
        {label}
        <ColorPicker
          compact
          id={`document-text-${field}`}
          label={label}
          value={object[field]}
          onChange={(value) => patch({ [field]: value })}
        />
      </label>
    ) : null;

  const checkField = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );

  const thumb = (next: DocumentTextObject, label: string, onClick: () => void) => (
    <Button
      variant="outline"
      size="xl"
      key={label}
      type="button"
      aria-label={label}
      className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border p-1 hover:bg-accent"
      onClick={onClick}
    >
      <img
        alt=""
        className="max-h-full max-w-full"
        src={`data:image/svg+xml;utf8,${encodeURIComponent(textObjectSvg(next))}`}
      />
    </Button>
  );

  const tabs: Array<[DocumentTextTab, string]> = [
    ['textbox', t('document.textBox', 'Text box')],
    ['quickparts', t('document.quickParts', 'Quick Parts')],
    ['wordart', t('document.wordArt', 'WordArt')],
    ['dropcap', t('document.dropCap', 'Drop cap')],
    ['signature', t('document.signatureLine', 'Signature line')],
    ['datetime', t('document.dateTime', 'Date & time')],
    ['object', t('document.object', 'Object')],
  ];

  const allBlocks = [...BUILDING_BLOCKS, ...userBlocks];
  const visibleBlocks = searchBuildingBlocks(allBlocks, blockQuery, blockCategory);
  const flow =
    object && (object.nextId || object.previousId)
      ? flowLinkedText(
          located.map((entry) => entry.object),
          object.id,
        )
      : null;
  const paragraphType = editor.isActive('heading') ? 'heading' : 'paragraph';
  const dropCap = normalizeDropCap(editor.getAttributes(paragraphType));
  const applyDropCap = (next: Parameters<typeof dropCapAttrs>[0]) => {
    editor.chain().focus().updateAttributes(paragraphType, dropCapAttrs(next)).run();
  };

  return (
    <div className="flex shrink-0 flex-col gap-1 border-b border-border bg-(--shell-background) px-2 py-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <div
          className="flex flex-wrap gap-1"
          role="tablist"
          aria-label={t('document.textTab', 'Text')}
          onKeyDown={(event) => handleRovingKeyDown(event, '[role="tab"]')}
        >
          {tabs.map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={tab === id ? 'default' : 'ghost'}
              className="h-7 text-xs"
              role="tab"
              aria-selected={tab === id}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>

      <DocumentTextBarGalleries
        {...{
          editor,
          documentTitle,
          t,
          i18n,
          tab,
          drawArmed,
          setDrawArmed,
          blockQuery,
          setBlockQuery,
          blockCategory,
          setBlockCategory,
          setUserBlocks,
          blockName,
          setBlockName,
          editingBlock,
          setEditingBlock,
          linkTarget,
          setLinkTarget,
          object,
          located,
          insertObject,
          patch,
          replaceObjects,
          jumpTo,
          numberField,
          selectField,
          colourField,
          checkField,
          thumb,
          visibleBlocks,
          flow,
        }}
      />
      <DocumentTextBarObjects
        {...{
          editor,
          t,
          tab,
          wordArtText,
          setWordArtText,
          dateFormat,
          setDateFormat,
          dateLocale,
          setDateLocale,
          dateUpdate,
          setDateUpdate,
          objectType,
          setObjectType,
          signName,
          setSignName,
          object,
          insertObject,
          patch,
          numberField,
          selectField,
          colourField,
          checkField,
          thumb,
          dropCap,
          applyDropCap,
        }}
      />
    </div>
  );
}
