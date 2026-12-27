import { NodeSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  applyTextBoxGallery,
  applyWordArtStyle,
  BUILDING_BLOCK_CATEGORIES,
  BUILDING_BLOCKS,
  type BuildingBlock,
  type BuildingBlockCategory,
  breakTextBoxLink,
  convertEmbeddedObject,
  DATE_TIME_FORMATS,
  type DocumentTextObject,
  dateTimeFieldToken,
  defaultEmbeddedObject,
  defaultSignatureLine,
  defaultWordArt,
  deleteBuildingBlock,
  dropCapAttrs,
  flowLinkedText,
  formatDateTime,
  HORIZONTAL_LINE_STYLES,
  horizontalLineObject,
  linkTextBoxes,
  normalizeBuildingBlock,
  normalizeDropCap,
  normalizeTextObject,
  OBJECT_TYPES,
  resolveBuildingBlock,
  searchBuildingBlocks,
  signSignatureLine,
  TEXT_BOX_AUTOFIT,
  TEXT_BOX_EFFECTS,
  TEXT_BOX_FILL_KINDS,
  TEXT_BOX_GALLERY,
  TEXT_BOX_OUTLINE_DASHES,
  TEXT_BOX_VERTICAL_ALIGN,
  TEXT_BOX_WRAP,
  textObjectSvg,
  upsertBuildingBlock,
  WORDART_GALLERY,
  WORDART_TRANSFORMS,
} from '@/lib/document/insert-text';

/**
 * Transient Insert > Text bar (insert-bar pattern, no in-panel
 * toolbar): text box gallery + draw, formatting + linked boxes,
 * Quick Parts / Building Blocks Organizer, WordArt, drop cap,
 * signature line, date & time, embedded objects, horizontal line.
 * Engine: src/lib/document/insert-text.ts; contract
 * docs/plans/document-insert-text.md.
 */

export type DocumentTextTab =
  'textbox' | 'quickparts' | 'wordart' | 'dropcap' | 'signature' | 'datetime' | 'object';

const BLOCKS_STORAGE_KEY = 'dockflow-document-building-blocks';

function loadUserBlocks(): BuildingBlock[] {
  try {
    const raw = JSON.parse(localStorage.getItem(BLOCKS_STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.map(normalizeBuildingBlock).filter((b) => !b.builtIn) : [];
  } catch {
    return [];
  }
}

interface LocatedObject {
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
  documentTitle?: string;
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
      localStorage.setItem(BLOCKS_STORAGE_KEY, JSON.stringify(userBlocks));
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
        <input
          id={`document-text-${field}`}
          type="color"
          className="h-7 w-9 rounded border border-border bg-transparent"
          value={object[field]}
          onChange={(event) => patch({ [field]: event.target.value })}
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
    <button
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
    </button>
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
        >
          {tabs.map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={tab === id ? 'default' : 'ghost'}
              className="h-7 text-xs"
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
          <HoverAnimatedIcon icon={XIcon} size={14} />
        </Button>
      </div>

      {tab === 'textbox' ? (
        <>
          <div className="flex flex-wrap items-center gap-1">
            {TEXT_BOX_GALLERY.map((entry) =>
              thumb(applyTextBoxGallery(entry.id), entry.label, () =>
                insertObject(applyTextBoxGallery(entry.id)),
              ),
            )}
            <Button
              size="sm"
              variant={drawArmed ? 'default' : 'ghost'}
              className="h-7 text-xs"
              onClick={() => setDrawArmed((armed) => !armed)}
            >
              {t('document.drawTextBox', 'Draw text box')}
            </Button>
            {drawArmed ? (
              <span className="text-xs text-muted-foreground">
                {t('document.drawTextBoxHint', 'Drag on the page to size the text box.')}
              </span>
            ) : null}
            {HORIZONTAL_LINE_STYLES.map((style) => (
              <Button
                key={style.id}
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => insertObject(horizontalLineObject(style.id))}
              >
                {t('document.horizontalLine', 'Horizontal line')}: {style.label}
              </Button>
            ))}
          </div>
          {object?.kind === 'textbox' ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <textarea
                aria-label={t('document.textBoxText', 'Text box text')}
                className="h-14 w-56 rounded-md border border-border bg-transparent px-2 py-1 text-xs"
                value={object.text}
                onChange={(event) => patch({ text: event.target.value })}
              />
              {numberField(
                'document-text-width',
                t('document.pictureWidth', 'Width (cm)'),
                object.widthCm,
                0.1,
                0.5,
                40,
                (v) => patch({ widthCm: v }),
              )}
              {numberField(
                'document-text-height',
                t('document.pictureHeight', 'Height (cm)'),
                object.heightCm,
                0.1,
                0.3,
                40,
                (v) => patch({ heightCm: v }),
              )}
              {numberField(
                'document-text-rotation',
                t('document.shapeRotation', 'Rotation°'),
                object.rotation,
                5,
                -360,
                360,
                (v) => patch({ rotation: v }),
              )}
              {selectField(
                'document-text-fill-kind',
                t('document.shapeFill', 'Fill'),
                object.fillKind,
                TEXT_BOX_FILL_KINDS,
                (v) => patch({ fillKind: v as DocumentTextObject['fillKind'] }),
              )}
              {colourField('fill', t('document.shapeFillColour', 'Fill colour'))}
              {object.fillKind === 'gradient'
                ? colourField('gradientTo', t('document.shapeGradientTo', 'Gradient to'))
                : null}
              {colourField('outline', t('document.shapeOutline', 'Outline'))}
              {numberField(
                'document-text-outline-width',
                t('document.shapeOutlineWidth', 'Outline pt'),
                object.outlineWidthPt,
                0.25,
                0,
                12,
                (v) => patch({ outlineWidthPt: v }),
              )}
              {selectField(
                'document-text-dash',
                t('document.shapeDash', 'Dash'),
                object.outlineDash,
                TEXT_BOX_OUTLINE_DASHES,
                (v) => patch({ outlineDash: v as DocumentTextObject['outlineDash'] }),
              )}
              {selectField(
                'document-text-effect',
                t('document.shapeEffect', 'Effect'),
                object.effect,
                TEXT_BOX_EFFECTS,
                (v) => patch({ effect: v as DocumentTextObject['effect'] }),
              )}
              {numberField(
                'document-text-columns',
                t('document.textColumns', 'Columns'),
                object.columns,
                1,
                1,
                4,
                (v) => patch({ columns: v }),
              )}
              {numberField(
                'document-text-column-gap',
                t('document.textColumnGap', 'Column gap (cm)'),
                object.columnGapCm,
                0.1,
                0,
                3,
                (v) => patch({ columnGapCm: v }),
              )}
              {numberField(
                'document-text-margin-top',
                t('document.textMarginTop', 'Margin top'),
                object.marginTopCm,
                0.05,
                0,
                3,
                (v) => patch({ marginTopCm: v }),
              )}
              {numberField(
                'document-text-margin-right',
                t('document.textMarginRight', 'Margin right'),
                object.marginRightCm,
                0.05,
                0,
                3,
                (v) => patch({ marginRightCm: v }),
              )}
              {numberField(
                'document-text-margin-bottom',
                t('document.textMarginBottom', 'Margin bottom'),
                object.marginBottomCm,
                0.05,
                0,
                3,
                (v) => patch({ marginBottomCm: v }),
              )}
              {numberField(
                'document-text-margin-left',
                t('document.textMarginLeft', 'Margin left'),
                object.marginLeftCm,
                0.05,
                0,
                3,
                (v) => patch({ marginLeftCm: v }),
              )}
              {selectField(
                'document-text-autofit',
                t('document.textAutofit', 'Autofit'),
                object.autofit,
                TEXT_BOX_AUTOFIT,
                (v) => patch({ autofit: v as DocumentTextObject['autofit'] }),
              )}
              {selectField(
                'document-text-wrap',
                t('document.textWrap', 'Wrap text'),
                object.wrap,
                TEXT_BOX_WRAP,
                (v) => patch({ wrap: v as DocumentTextObject['wrap'] }),
              )}
              {selectField(
                'document-text-valign',
                t('document.textVerticalAlign', 'Vertical align'),
                object.verticalAlign,
                TEXT_BOX_VERTICAL_ALIGN,
                (v) => patch({ verticalAlign: v as DocumentTextObject['verticalAlign'] }),
              )}
              {numberField(
                'document-text-font-size',
                t('document.textFontSize', 'Font pt'),
                object.fontSizePt,
                1,
                6,
                96,
                (v) => patch({ fontSizePt: v }),
              )}
              {selectField(
                'document-text-align',
                t('document.shapeTextAlign', 'Text align'),
                object.textAlign,
                ['left', 'center', 'right', 'justify'],
                (v) => patch({ textAlign: v as DocumentTextObject['textAlign'] }),
              )}
              {colourField('textColour', t('document.textColour', 'Text colour'))}
              {checkField(t('document.bold', 'Bold'), object.bold, (v) => patch({ bold: v }))}
              {checkField(t('document.italic', 'Italic'), object.italic, (v) =>
                patch({ italic: v }),
              )}
              <label
                htmlFor="document-text-link-target"
                className="flex items-center gap-1 text-xs text-muted-foreground"
              >
                {t('document.linkTextBox', 'Link to')}
                <select
                  id="document-text-link-target"
                  className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                  value={linkTarget}
                  onChange={(event) => setLinkTarget(event.target.value)}
                >
                  <option value="">{t('document.textSelectBox', 'Select box')}</option>
                  {located
                    .filter((entry) => entry.object.id !== object.id && !entry.object.previousId)
                    .map((entry) => (
                      <option key={entry.object.id} value={entry.object.id}>
                        {entry.object.text.slice(0, 24) || entry.object.id}
                      </option>
                    ))}
                </select>
              </label>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={!linkTarget || Boolean(object.nextId)}
                onClick={() =>
                  replaceObjects(
                    linkTextBoxes(
                      located.map((entry) => entry.object),
                      object.id,
                      linkTarget,
                    ),
                  )
                }
              >
                {t('document.createLink', 'Create link')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={!object.nextId && !object.previousId}
                onClick={() =>
                  replaceObjects(
                    breakTextBoxLink(
                      located.map((entry) => entry.object),
                      object.id,
                    ),
                  )
                }
              >
                {t('document.breakLink', 'Break link')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={!object.previousId}
                onClick={() => jumpTo(object.previousId)}
              >
                {t('document.previousBox', 'Previous box')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={!object.nextId}
                onClick={() => jumpTo(object.nextId)}
              >
                {t('document.nextBox', 'Next box')}
              </Button>
              {flow ? (
                <span className="text-xs text-muted-foreground">
                  {flow.overflow
                    ? t('document.linkedOverflow', 'Overflow: {{count}} characters do not fit', {
                        count: flow.overflow.length,
                      })
                    : t('document.linkedFits', 'Linked text fits')}
                </span>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => editor.chain().focus().deleteSelection().run()}
              >
                {t('document.textDelete', 'Delete')}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t('document.textBoxHint', 'Insert a text box, or select one to format and link it.')}
            </p>
          )}
        </>
      ) : null}

      {tab === 'quickparts' ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label={t('document.buildingBlockSearch', 'Search building blocks')}
              placeholder={t('document.buildingBlockSearch', 'Search building blocks')}
              className="h-7 w-44 text-xs"
              value={blockQuery}
              onChange={(event) => setBlockQuery(event.target.value)}
            />
            <label
              htmlFor="document-block-category"
              className="flex items-center gap-1 text-xs text-muted-foreground"
            >
              {t('document.buildingBlockCategory', 'Category')}
              <select
                id="document-block-category"
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={blockCategory}
                onChange={(event) =>
                  setBlockCategory(event.target.value as BuildingBlockCategory | 'all')
                }
              >
                <option value="all">{t('document.allCategories', 'All')}</option>
                {BUILDING_BLOCK_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t(`document.textOption.${category}`, category)}
                  </option>
                ))}
              </select>
            </label>
            <Input
              aria-label={t('document.quickPartName', 'Quick Part name')}
              placeholder={t('document.quickPartName', 'Quick Part name')}
              className="h-7 w-36 text-xs"
              value={blockName}
              onChange={(event) => setBlockName(event.target.value)}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                const { from, to } = editor.state.selection;
                const selected = editor.state.doc.textBetween(from, to, '\n');
                if (!selected.trim()) return;
                setUserBlocks((blocks) =>
                  upsertBuildingBlock(blocks, {
                    id: '',
                    name: blockName.trim() || selected.slice(0, 40),
                    category: 'autotext',
                    description: '',
                    content: selected,
                    builtIn: false,
                  }),
                );
                setBlockName('');
              }}
            >
              {t('document.saveSelectionQuickPart', 'Save selection to Quick Parts')}
            </Button>
          </div>
          <div className="flex max-h-36 flex-wrap gap-1 overflow-auto">
            {visibleBlocks.map((entry) => (
              <span key={entry.id} className="flex items-center gap-0.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => {
                    const resolved = resolveBuildingBlock(entry, {
                      title: documentTitle ?? '',
                      page: 1,
                      totalPages: 1,
                      locale: i18n.language,
                    });
                    if (resolved) editor.chain().focus().insertContent(resolved).run();
                  }}
                >
                  {entry.name}
                </Button>
                {!entry.builtIn ? (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-1 text-xs"
                      onClick={() => setEditingBlock(entry)}
                    >
                      {t('document.edit', 'Edit')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-1 text-xs"
                      onClick={() =>
                        setUserBlocks((blocks) => deleteBuildingBlock(blocks, entry.id))
                      }
                    >
                      {t('document.textDelete', 'Delete')}
                    </Button>
                  </>
                ) : null}
              </span>
            ))}
          </div>
          {editingBlock ? (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label={t('document.quickPartName', 'Quick Part name')}
                className="h-7 w-36 text-xs"
                value={editingBlock.name}
                onChange={(event) => setEditingBlock({ ...editingBlock, name: event.target.value })}
              />
              <textarea
                aria-label={t('document.buildingBlockContent', 'Building block content')}
                className="h-14 w-64 rounded-md border border-border bg-transparent px-2 py-1 text-xs"
                value={editingBlock.content}
                onChange={(event) =>
                  setEditingBlock({ ...editingBlock, content: event.target.value })
                }
              />
              <Button
                size="sm"
                className="h-7 text-xs"
                onClick={() => {
                  setUserBlocks((blocks) => upsertBuildingBlock(blocks, editingBlock));
                  setEditingBlock(null);
                }}
              >
                {t('document.save', 'Save')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => setEditingBlock(null)}
              >
                {t('document.cancel', 'Cancel')}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t(
                'document.buildingBlocksHint',
                'Building Blocks Organizer: insert AutoText, document properties and fields; edit or delete your own blocks.',
              )}
            </p>
          )}
        </div>
      ) : null}

      {tab === 'wordart' ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label={t('document.wordArtText', 'WordArt text')}
              className="h-7 w-44 text-xs"
              value={object?.kind === 'wordart' ? object.text : wordArtText}
              onChange={(event) => {
                setWordArtText(event.target.value);
                if (object?.kind === 'wordart') patch({ text: event.target.value });
              }}
            />
            {WORDART_GALLERY.map((style) =>
              thumb(
                applyWordArtStyle(defaultWordArt(wordArtText || 'WordArt'), style.id),
                style.label,
                () => {
                  if (object?.kind === 'wordart') {
                    editor
                      .chain()
                      .focus()
                      .updateAttributes('documentTextBox', {
                        object: applyWordArtStyle(object, style.id),
                      })
                      .run();
                  } else {
                    insertObject(
                      applyWordArtStyle(defaultWordArt(wordArtText || 'WordArt'), style.id),
                    );
                  }
                },
              ),
            )}
          </div>
          {object?.kind === 'wordart' ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {selectField(
                'document-wordart-transform',
                t('document.wordArtTransform', 'Transform'),
                object.transform,
                WORDART_TRANSFORMS,
                (v) => patch({ transform: v as DocumentTextObject['transform'] }),
              )}
              {selectField(
                'document-wordart-fill',
                t('document.shapeFill', 'Fill'),
                object.fillKind,
                TEXT_BOX_FILL_KINDS,
                (v) => patch({ fillKind: v as DocumentTextObject['fillKind'] }),
              )}
              {colourField('fill', t('document.shapeFillColour', 'Fill colour'))}
              {colourField('gradientTo', t('document.shapeGradientTo', 'Gradient to'))}
              {colourField('outline', t('document.shapeOutline', 'Outline'))}
              {numberField(
                'document-wordart-outline-width',
                t('document.shapeOutlineWidth', 'Outline pt'),
                object.outlineWidthPt,
                0.25,
                0,
                12,
                (v) => patch({ outlineWidthPt: v }),
              )}
              {selectField(
                'document-wordart-effect',
                t('document.shapeEffect', 'Effect'),
                object.effect,
                TEXT_BOX_EFFECTS,
                (v) => patch({ effect: v as DocumentTextObject['effect'] }),
              )}
              {numberField(
                'document-wordart-size',
                t('document.textFontSize', 'Font pt'),
                object.fontSizePt,
                2,
                6,
                96,
                (v) => patch({ fontSizePt: v }),
              )}
              {numberField(
                'document-wordart-spacing',
                t('document.letterSpacing', 'Letter spacing pt'),
                object.letterSpacingPt,
                0.5,
                -2,
                20,
                (v) => patch({ letterSpacingPt: v }),
              )}
              {numberField(
                'document-wordart-width',
                t('document.pictureWidth', 'Width (cm)'),
                object.widthCm,
                0.5,
                0.5,
                40,
                (v) => patch({ widthCm: v }),
              )}
              {numberField(
                'document-wordart-height',
                t('document.pictureHeight', 'Height (cm)'),
                object.heightCm,
                0.5,
                0.3,
                40,
                (v) => patch({ heightCm: v }),
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => editor.chain().focus().deleteSelection().run()}
              >
                {t('document.textDelete', 'Delete')}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t(
                'document.wordArtHint',
                'Pick a style to insert WordArt, or select WordArt to transform it.',
              )}
            </p>
          )}
        </div>
      ) : null}

      {tab === 'dropcap' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {(['none', 'dropped', 'in-margin'] as const).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant={(dropCap.mode ?? 'none') === mode ? 'default' : 'ghost'}
              className="h-7 text-xs"
              onClick={() => applyDropCap(mode === 'none' ? null : { ...dropCap, mode })}
            >
              {t(`document.textOption.${mode}`, mode)}
            </Button>
          ))}
          {numberField(
            'document-dropcap-lines',
            t('document.dropCapLines', 'Lines to drop'),
            dropCap.lines,
            1,
            1,
            10,
            (v) => applyDropCap({ ...dropCap, mode: dropCap.mode ?? 'dropped', lines: v }),
          )}
          {numberField(
            'document-dropcap-distance',
            t('document.dropCapDistance', 'Distance (cm)'),
            dropCap.distanceCm,
            0.05,
            0,
            2,
            (v) => applyDropCap({ ...dropCap, mode: dropCap.mode ?? 'dropped', distanceCm: v }),
          )}
          <Input
            aria-label={t('document.dropCapFont', 'Drop cap font')}
            placeholder={t('document.dropCapFont', 'Drop cap font')}
            className="h-7 w-36 text-xs"
            value={dropCap.fontFamily}
            onChange={(event) =>
              applyDropCap({
                ...dropCap,
                mode: dropCap.mode ?? 'dropped',
                fontFamily: event.target.value,
              })
            }
          />
          <span className="text-xs text-muted-foreground">
            {t('document.dropCapHint', 'Applies to the current paragraph.')}
          </span>
        </div>
      ) : null}

      {tab === 'signature' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {object?.kind === 'signature' ? (
            <>
              <Input
                aria-label={t('document.signerName', 'Signer name')}
                placeholder={t('document.signerName', 'Signer name')}
                className="h-7 w-40 text-xs"
                value={object.signerName}
                onChange={(e) => patch({ signerName: e.target.value })}
              />
              <Input
                aria-label={t('document.signerTitle', 'Signer title')}
                placeholder={t('document.signerTitle', 'Signer title')}
                className="h-7 w-40 text-xs"
                value={object.signerTitle}
                onChange={(e) => patch({ signerTitle: e.target.value })}
              />
              <Input
                aria-label={t('document.signerEmail', 'Signer email')}
                placeholder={t('document.signerEmail', 'Signer email')}
                className="h-7 w-44 text-xs"
                value={object.signerEmail}
                onChange={(e) => patch({ signerEmail: e.target.value })}
              />
              <Input
                aria-label={t('document.signatureInstructions', 'Instructions')}
                placeholder={t('document.signatureInstructions', 'Instructions')}
                className="h-7 w-52 text-xs"
                value={object.instructions}
                onChange={(e) => patch({ instructions: e.target.value })}
              />
              {checkField(t('document.showDate', 'Show date'), object.showDate, (v) =>
                patch({ showDate: v }),
              )}
              {checkField(
                t('document.allowComments', 'Allow comments'),
                object.allowComments,
                (v) => patch({ allowComments: v }),
              )}
              <Input
                aria-label={t('document.signName', 'Type name to sign')}
                placeholder={t('document.signName', 'Type name to sign')}
                className="h-7 w-44 text-xs"
                value={signName}
                onChange={(e) => setSignName(e.target.value)}
              />
              <Button
                size="sm"
                className="h-7 text-xs"
                disabled={!signName.trim()}
                onClick={() =>
                  editor
                    .chain()
                    .focus()
                    .updateAttributes('documentTextBox', {
                      object: signSignatureLine(object, signName),
                    })
                    .run()
                }
              >
                {t('document.sign', 'Sign')}
              </Button>
              {object.signedAt ? (
                <span className="text-xs text-muted-foreground">
                  {t('document.signedOn', 'Signed {{date}}', {
                    date: object.signedAt.slice(0, 10),
                  })}
                </span>
              ) : null}
            </>
          ) : (
            <Button
              size="sm"
              className="h-7 text-xs"
              onClick={() => insertObject(defaultSignatureLine())}
            >
              {t('document.insertSignatureLine', 'Insert signature line')}
            </Button>
          )}
        </div>
      ) : null}

      {tab === 'datetime' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <label
            htmlFor="document-datetime-format"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.dateTimeFormat', 'Format')}
            <select
              id="document-datetime-format"
              className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
              value={dateFormat}
              onChange={(event) => setDateFormat(event.target.value)}
            >
              {DATE_TIME_FORMATS.map((format) => (
                <option key={format.id} value={format.id}>
                  {formatDateTime(new Date(), format.id, dateLocale)}
                </option>
              ))}
            </select>
          </label>
          <label
            htmlFor="document-datetime-language"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.dateTimeLanguage', 'Language')}
            <select
              id="document-datetime-language"
              className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
              value={dateLocale}
              onChange={(event) => setDateLocale(event.target.value)}
            >
              <option value="en-GB">English</option>
              <option value="cs-CZ">Čeština</option>
              <option value="sk-SK">Slovenčina</option>
            </select>
          </label>
          {checkField(
            t('document.updateAutomatically', 'Update automatically'),
            dateUpdate,
            setDateUpdate,
          )}
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContent(
                  dateUpdate
                    ? dateTimeFieldToken(dateFormat)
                    : formatDateTime(new Date(), dateFormat, dateLocale),
                )
                .run()
            }
          >
            {t('document.insertDateTime', 'Insert date & time')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
          >
            {t('document.horizontalRule', 'Horizontal rule')}
          </Button>
        </div>
      ) : null}

      {tab === 'object' ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label
              htmlFor="document-object-type"
              className="flex items-center gap-1 text-xs text-muted-foreground"
            >
              {t('document.objectType', 'Object type')}
              <select
                id="document-object-type"
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={object?.kind === 'object' ? object.objectType : objectType}
                onChange={(event) => {
                  setObjectType(event.target.value);
                  if (object?.kind === 'object') {
                    editor
                      .chain()
                      .focus()
                      .updateAttributes('documentTextBox', {
                        object: convertEmbeddedObject(object, event.target.value),
                      })
                      .run();
                  }
                }}
              >
                {OBJECT_TYPES.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {t(`document.textOption.${entry.id}`, entry.label)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              size="sm"
              className="h-7 text-xs"
              onClick={() => insertObject(defaultEmbeddedObject(objectType))}
            >
              {t('document.objectCreateNew', 'Create new')}
            </Button>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              {t('document.objectFromFile', 'From file')}
              <input
                type="file"
                className="w-44 text-xs"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  void file
                    .slice(0, 50_000)
                    .text()
                    .then((content) =>
                      insertObject(
                        normalizeTextObject({
                          ...defaultEmbeddedObject(objectType),
                          fileName: file.name,
                          content,
                        }),
                      ),
                    );
                }}
              />
            </label>
            {object?.kind === 'object' ? (
              <>
                {checkField(
                  t('document.displayAsIcon', 'Display as icon'),
                  object.displayAsIcon,
                  (v) => patch({ displayAsIcon: v }),
                )}
                {checkField(t('document.linkToFile', 'Link to file'), object.linkToFile, (v) =>
                  patch({ linkToFile: v }),
                )}
                <span className="text-xs text-muted-foreground">
                  {object.fileName || t('document.embeddedObject', 'Embedded object')}
                </span>
              </>
            ) : null}
          </div>
          {object?.kind === 'object' ? (
            <textarea
              aria-label={t('document.objectContent', 'Object content (edit in place)')}
              placeholder={t('document.objectContent', 'Object content (edit in place)')}
              className="h-20 w-full max-w-xl rounded-md border border-border bg-transparent px-2 py-1 font-mono text-xs"
              value={object.content}
              onChange={(event) => patch({ content: event.target.value })}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              {t(
                'document.objectHint',
                'Create a new embedded object or insert one from a file; select it to edit in place or convert its type.',
              )}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
