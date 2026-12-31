/** Extracted from DocumentTextBar (ratchet split); behaviour unchanged. */

import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import type { Editor } from '@tiptap/react';
import {
  applyTextBoxGallery,
  BUILDING_BLOCK_CATEGORIES,
  type BuildingBlock,
  type BuildingBlockCategory,
  breakTextBoxLink,
  type DocumentTextObject,
  deleteBuildingBlock,
  HORIZONTAL_LINE_STYLES,
  horizontalLineObject,
  linkTextBoxes,
  resolveBuildingBlock,
  TEXT_BOX_AUTOFIT,
  TEXT_BOX_EFFECTS,
  TEXT_BOX_FILL_KINDS,
  TEXT_BOX_GALLERY,
  TEXT_BOX_OUTLINE_DASHES,
  TEXT_BOX_VERTICAL_ALIGN,
  TEXT_BOX_WRAP,
  upsertBuildingBlock,
} from '../../functions/insert-text';
import type { DocumentTextTab, LocatedObject } from './DocumentTextBar';

interface DocumentTextBarGalleriesProps {
  editor: Editor;
  documentTitle: string | undefined;
  t: import('i18next').TFunction<'translation', undefined>;
  i18n: import('i18next').i18n;
  tab: DocumentTextTab;
  drawArmed: boolean;
  setDrawArmed: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  blockQuery: string;
  setBlockQuery: import('react').Dispatch<import('react').SetStateAction<string>>;
  blockCategory:
    | 'all'
    | 'autotext'
    | 'cover'
    | 'document-property'
    | 'field'
    | 'footer'
    | 'header'
    | 'table'
    | 'text-box';
  setBlockCategory: import('react').Dispatch<
    import('react').SetStateAction<
      | 'all'
      | 'autotext'
      | 'cover'
      | 'document-property'
      | 'field'
      | 'footer'
      | 'header'
      | 'table'
      | 'text-box'
    >
  >;
  setUserBlocks: import('react').Dispatch<import('react').SetStateAction<BuildingBlock[]>>;
  blockName: string;
  setBlockName: import('react').Dispatch<import('react').SetStateAction<string>>;
  editingBlock: BuildingBlock | null;
  setEditingBlock: import('react').Dispatch<import('react').SetStateAction<BuildingBlock | null>>;
  linkTarget: string;
  setLinkTarget: import('react').Dispatch<import('react').SetStateAction<string>>;
  object: DocumentTextObject | null;
  located: LocatedObject[];
  insertObject: (next: DocumentTextObject) => void;
  patch: (partial: Partial<DocumentTextObject>) => void;
  replaceObjects: (next: DocumentTextObject[]) => void;
  jumpTo: (id: string | null) => void;
  numberField: (
    id: string,
    label: string,
    value: number,
    step: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
  ) => import('react').JSX.Element;
  selectField: (
    id: string,
    label: string,
    value: string,
    options: readonly string[],
    onChange: (value: string) => void,
  ) => import('react').JSX.Element;
  colourField: (
    field: 'fill' | 'gradientTo' | 'outline' | 'textColour',
    label: string,
  ) => import('react').JSX.Element | null;
  checkField: (
    label: string,
    checked: boolean,
    onChange: (value: boolean) => void,
  ) => import('react').JSX.Element;
  thumb: (
    next: DocumentTextObject,
    label: string,
    onClick: () => void,
  ) => import('react').JSX.Element;
  visibleBlocks: BuildingBlock[];
  flow: import('../../functions/insert-text/part-02').LinkedFlowResult | null;
}

export function DocumentTextBarGalleries({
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
}: DocumentTextBarGalleriesProps) {
  return (
    <>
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
              <Textarea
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
                <ChoiceSelect
                  id="document-text-link-target"
                  className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                  value={linkTarget}
                  onValueChange={(event) => setLinkTarget(event)}
                >
                  <option value="">{t('document.textSelectBox', 'Select box')}</option>
                  {located
                    .filter((entry) => entry.object.id !== object.id && !entry.object.previousId)
                    .map((entry) => (
                      <option key={entry.object.id} value={entry.object.id}>
                        {entry.object.text.slice(0, 24) || entry.object.id}
                      </option>
                    ))}
                </ChoiceSelect>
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
                {t('document.deleteSelection', 'Delete selection')}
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
              <ChoiceSelect
                id="document-block-category"
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={blockCategory}
                onValueChange={(event) => setBlockCategory(event as BuildingBlockCategory | 'all')}
              >
                <option value="all">{t('document.allCategories', 'All')}</option>
                {BUILDING_BLOCK_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t(`document.textOption.${category}`, category)}
                  </option>
                ))}
              </ChoiceSelect>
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
                      {t('document.deleteBuildingBlock', 'Delete building block')}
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
              <Textarea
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
    </>
  );
}
