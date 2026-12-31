import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addSmartArtItem,
  changeSmartArtLayout,
  type DocumentSmartArt,
  defaultSmartArt,
  moveSmartArtItem,
  normalizeSmartArt,
  removeSmartArtItem,
  resetSmartArt,
  SMARTART_CATEGORIES,
  SMARTART_COLOUR_SCHEMES,
  SMARTART_LAYOUTS,
  SMARTART_STYLES,
  type SmartArtCategory,
  setSmartArtItemLevel,
  setSmartArtItemText,
  smartArtSvg,
  smartArtToShapes,
  smartArtToText,
} from '../../functions/smartart';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

/**
 * Transient Insert > SmartArt bar (shapes/insert-bar pattern, no
 * in-panel toolbar): category gallery inserts at the cursor; with a
 * graphic selected, the text pane (add/remove/move/promote/demote
 * items), layout, colour scheme, style, size, reset graphic and
 * convert to text/shapes. Engine: packages/client/src/lib/document/smartart.ts;
 * contract .agents/requirements/document-smartart.md.
 */

function selectedSmartArt(editor: Editor): DocumentSmartArt | null {
  if (!editor.isActive('documentSmartArt')) return null;
  return normalizeSmartArt(editor.getAttributes('documentSmartArt').smartart);
}

export function DocumentSmartArtBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState<SmartArtCategory>('list');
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

  const graphic = selectedSmartArt(editor);

  const insert = (layoutId: string) => {
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'documentSmartArt',
        attrs: { smartart: defaultSmartArt(layoutId) },
      } as never)
      .run();
  };

  const replace = (next: DocumentSmartArt) => {
    editor
      .chain()
      .focus()
      .updateAttributes('documentSmartArt', { smartart: normalizeSmartArt(next) })
      .run();
  };

  const convert = (kind: 'text' | 'shapes') => {
    if (!graphic) return;
    const { from, to } = editor.state.selection;
    const content =
      kind === 'text'
        ? smartArtToText(graphic)
            .split('\n')
            .map((line) => ({
              type: 'paragraph',
              content: line.trim()
                ? [
                    {
                      type: 'text',
                      text: `${'    '.repeat(line.length - line.trimStart().length)}${line.trim()}`,
                    },
                  ]
                : [],
            }))
        : smartArtToShapes(graphic).map((shape) => ({
            type: 'documentShape',
            attrs: { shape },
          }));
    editor
      .chain()
      .focus()
      .insertContentAt({ from, to }, content as never)
      .run();
    onClose();
  };

  const selectField = (
    id: string,
    label: string,
    value: string,
    options: readonly string[],
    onChange: (value: string) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <ChoiceSelect
        id={id}
        className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
        value={value}
        onValueChange={(event) => onChange(event)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {t(`document.smartArtOption.${option}`, option)}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );

  // Shared NumericInput (UX phase 35): draft-until-commit, so
  // clearing a size never commits 0 mid-edit; bounds match
  // normalizeSmartArt.
  const numberField = (
    id: string,
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        step={0.1}
        min={min}
        max={max}
        className="h-7 w-16 text-xs"
        value={value}
        onChange={onChange}
      />
    </label>
  );

  return (
    <div className="flex shrink-0 flex-col gap-1 border-b border-border bg-(--shell-background) px-2 py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-medium">{t('document.smartArt', 'SmartArt')}</span>
        <label
          htmlFor="document-smartart-category"
          className="flex items-center gap-1 text-xs text-muted-foreground"
        >
          {t('document.shapeCategory', 'Category')}
          <ChoiceSelect
            id="document-smartart-category"
            className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
            value={category}
            onValueChange={(event) => setCategory(event as SmartArtCategory)}
          >
            {SMARTART_CATEGORIES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`document.smartArtCategoryName.${entry}`, entry)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>

      <div className="flex flex-wrap gap-1">
        {SMARTART_LAYOUTS.filter((entry) => entry.category === category).map((entry) => (
          <Button
            variant="outline"
            size="icon-sm"
            key={entry.id}
            type="button"
            aria-label={entry.id}
            className="flex h-16 w-28 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border border-border p-1 hover:bg-accent"
            onClick={() => insert(entry.id)}
          >
            <img
              alt=""
              className="min-h-0 w-full flex-1"
              src={`data:image/svg+xml;utf8,${encodeURIComponent(smartArtSvg(defaultSmartArt(entry.id)))}`}
            />
            <span className="text-mini text-muted-foreground">{entry.id}</span>
          </Button>
        ))}
      </div>

      {graphic ? (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label
              htmlFor="document-smartart-layout"
              className="flex items-center gap-1 text-xs text-muted-foreground"
            >
              {t('document.smartArtLayout', 'Layout')}
              <ChoiceSelect
                id="document-smartart-layout"
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={graphic.layoutId}
                onValueChange={(event) => replace(changeSmartArtLayout(graphic, event))}
              >
                {SMARTART_LAYOUTS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.id}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            {selectField(
              'document-smartart-colours',
              t('document.smartArtColours', 'Colours'),
              graphic.colourSchemeId,
              SMARTART_COLOUR_SCHEMES.map((entry) => entry.id),
              (value) => replace({ ...graphic, colourSchemeId: value }),
            )}
            {selectField(
              'document-smartart-style',
              t('document.shapeStyle', 'Style'),
              graphic.styleId,
              SMARTART_STYLES,
              (value) => replace({ ...graphic, styleId: value as DocumentSmartArt['styleId'] }),
            )}
            {numberField(
              'document-smartart-width',
              t('document.pictureWidth', 'Width (cm)'),
              graphic.widthCm,
              4,
              40,
              (v) => replace({ ...graphic, widthCm: v }),
            )}
            {numberField(
              'document-smartart-height',
              t('document.pictureHeight', 'Height (cm)'),
              graphic.heightCm,
              3,
              40,
              (v) => replace({ ...graphic, heightCm: v }),
            )}
            <Input
              aria-label={t('document.pictureAltText', 'Alt text')}
              placeholder={t('document.pictureAltText', 'Alt text')}
              className="h-7 w-32 text-xs"
              value={graphic.altText}
              onChange={(event) => replace({ ...graphic, altText: event.target.value })}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => replace(resetSmartArt(graphic))}
            >
              {t('document.smartArtReset', 'Reset graphic')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => convert('text')}
            >
              {t('document.smartArtConvertText', 'Convert to text')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => convert('shapes')}
            >
              {t('document.smartArtConvertShapes', 'Convert to shapes')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => editor.chain().focus().deleteSelection().run()}
            >
              {t('document.smartArtDelete', 'Delete graphic')}
            </Button>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t('document.smartArtTextPane', 'Text pane')}
            </span>
            {graphic.items.map((item, index) => (
              <div
                key={item.id}
                className="flex items-center gap-1"
                style={{ paddingInlineStart: `${item.level * 24}px` }}
              >
                <Input
                  aria-label={`${t('document.smartArtTextPane', 'Text pane')} ${index + 1}`}
                  className="h-7 w-56 text-xs"
                  value={item.text}
                  onChange={(event) =>
                    replace(setSmartArtItemText(graphic, index, event.target.value))
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1 text-xs"
                  aria-label={t('document.smartArtMoveUp', 'Move up')}
                  onClick={() => replace(moveSmartArtItem(graphic, index, -1))}
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1 text-xs"
                  aria-label={t('document.smartArtMoveDown', 'Move down')}
                  onClick={() => replace(moveSmartArtItem(graphic, index, 1))}
                >
                  ↓
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1 text-xs"
                  aria-label={t('document.smartArtPromote', 'Promote')}
                  onClick={() => replace(setSmartArtItemLevel(graphic, index, item.level - 1))}
                >
                  ←
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1 text-xs"
                  aria-label={t('document.smartArtDemote', 'Demote')}
                  onClick={() => replace(setSmartArtItemLevel(graphic, index, item.level + 1))}
                >
                  →
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1 text-xs"
                  aria-label={t('document.smartArtRemoveItem', 'Remove item')}
                  onClick={() => replace(removeSmartArtItem(graphic, index))}
                >
                  ×
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-fit text-xs"
              onClick={() => replace(addSmartArtItem(graphic))}
            >
              {t('document.smartArtAddItem', 'Add item')}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t(
            'document.smartArtSelectHint',
            'Insert a SmartArt graphic, or select one in the document to edit its text and layout.',
          )}
        </p>
      )}
    </div>
  );
}
