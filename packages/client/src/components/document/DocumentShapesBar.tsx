import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useState } from 'react';
import { HexColorPicker } from 'react-colorful';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { handleRovingKeyDown } from '@/lib/accessibility/handle-roving-key-down';
import { applyShapeStyle } from '@/lib/document/apply-shape-style';
import { changeShape } from '@/lib/document/change-shape';
import { defaultDocumentIcon } from '@/lib/document/default-document-icon';
import { defaultDocumentShape } from '@/lib/document/default-document-shape';
import { normalizeDocumentShape } from '@/lib/document/normalize-document-shape';
import { searchIcons } from '@/lib/document/search-icons';
import { shapeSvg } from '@/lib/document/shape-svg';
import {
  type DocumentShape,
  SHAPE_CATALOGUE,
  SHAPE_CATEGORIES,
  SHAPE_EFFECTS,
  SHAPE_FILL_KINDS,
  SHAPE_OUTLINE_DASHES,
  SHAPE_STYLES,
  type ShapeCategory,
} from '@/lib/document/shapes';

/**
 * Transient Insert > Shapes / Icons bar (picture/insert-bar pattern,
 * no in-panel toolbar): category gallery + icon search insert at the
 * cursor (lock drawing mode keeps the bar open for repeats); with a
 * shape selected, its Word formatting — text, size, rotation/flips,
 * fill/gradient, outline/dash/arrowheads, effects, style gallery,
 * change shape, text direction/alignment/autofit/margin, alt text.
 * Engine: packages/client/src/lib/document/shapes.ts; contract
 * .agents/notes/requirements/document-shapes-icons.md.
 */

function selectedShape(editor: Editor): DocumentShape | null {
  if (!editor.isActive('documentShape')) return null;
  return normalizeDocumentShape(editor.getAttributes('documentShape').shape);
}

function Thumb({
  shape,
  label,
  onClick,
}: {
  shape: DocumentShape;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      size="xl"
      type="button"
      aria-label={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border p-1 hover:bg-accent"
      onClick={onClick}
    >
      <img
        alt=""
        className="h-full w-full"
        src={`data:image/svg+xml;utf8,${encodeURIComponent(shapeSvg(shape))}`}
      />
    </Button>
  );
}

export function DocumentShapesBar({
  editor,
  initialTab,
  onClose,
}: {
  editor: Editor;
  initialTab: 'shapes' | 'icons';
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'shapes' | 'icons'>(initialTab);
  const [category, setCategory] = useState<ShapeCategory>('basic');
  const [iconQuery, setIconQuery] = useState('');
  const [lockDrawing, setLockDrawing] = useState(false);
  const [colourField, setColourField] = useState<'fill' | 'gradientTo' | 'outline' | null>(null);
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

  const shape = selectedShape(editor);

  const insert = (next: DocumentShape) => {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'documentShape', attrs: { shape: next } } as never)
      .run();
    if (!lockDrawing) onClose();
  };

  const patch = (partial: Partial<DocumentShape>) => {
    if (!shape) return;
    editor
      .chain()
      .focus()
      .updateAttributes('documentShape', {
        shape: normalizeDocumentShape({ ...shape, ...partial }),
      })
      .run();
  };

  // Shared NumericInput (UX phase 35): draft-until-commit, so
  // clearing a size never commits 0 mid-edit; bounds match
  // normalizeDocumentShape.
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

  const colourButton = (field: 'fill' | 'gradientTo' | 'outline', label: string) =>
    shape ? (
      <span key={field} className="relative flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        <Button
          variant="outline"
          size="xs"
          type="button"
          aria-label={label}
          className="h-6 w-8 rounded border border-border"
          style={{ background: shape[field] }}
          onClick={() => setColourField(colourField === field ? null : field)}
        />
        {colourField === field ? (
          <span className="absolute top-8 start-0 z-20 rounded-md border border-border bg-popover p-2 shadow-(--popover-shadow)">
            <HexColorPicker color={shape[field]} onChange={(value) => patch({ [field]: value })} />
          </span>
        ) : null}
      </span>
    ) : null;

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
            {t(`document.shapeOption.${option}`, option)}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="flex shrink-0 flex-col gap-1 border-b border-border bg-(--shell-background) px-2 py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div
          className="flex gap-1"
          role="tablist"
          aria-label={t('document.shapes', 'Shapes')}
          onKeyDown={(event) => handleRovingKeyDown(event, '[role="tab"]')}
        >
          {(['shapes', 'icons'] as const).map((entry) => (
            <Button
              key={entry}
              size="sm"
              variant={tab === entry ? 'default' : 'ghost'}
              className="h-7 text-xs"
              role="tab"
              aria-selected={tab === entry}
              tabIndex={tab === entry ? 0 : -1}
              onClick={() => setTab(entry)}
            >
              {t(entry === 'shapes' ? 'document.shapes' : 'document.icons', entry)}
            </Button>
          ))}
        </div>
        {tab === 'shapes' ? (
          <label
            htmlFor="document-shape-category"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.shapeCategory', 'Category')}
            <select
              id="document-shape-category"
              className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
              value={category}
              onChange={(event) => setCategory(event.target.value as ShapeCategory)}
            >
              {SHAPE_CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>
                  {t(`document.shapeCategoryName.${entry}`, entry)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <Input
            aria-label={t('document.iconSearch', 'Search icons')}
            placeholder={t('document.iconSearch', 'Search icons')}
            className="h-7 w-40 text-xs"
            value={iconQuery}
            onChange={(event) => setIconQuery(event.target.value)}
          />
        )}
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={lockDrawing}
            onChange={(event) => setLockDrawing(event.target.checked)}
          />
          {t('document.shapeLockDrawing', 'Lock drawing mode')}
        </label>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>

      <div className="flex flex-wrap gap-1">
        {tab === 'shapes'
          ? SHAPE_CATALOGUE.filter((entry) => entry.category === category).map((entry) => (
              <Thumb
                key={entry.id}
                label={entry.id}
                shape={defaultDocumentShape(entry.id)}
                onClick={() => insert(defaultDocumentShape(entry.id))}
              />
            ))
          : searchIcons(iconQuery).map((entry) => (
              <Thumb
                key={entry.id}
                label={entry.id}
                shape={defaultDocumentIcon(entry.id)}
                onClick={() => insert(defaultDocumentIcon(entry.id))}
              />
            ))}
      </div>

      {shape ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Input
            aria-label={t('document.shapeText', 'Shape text')}
            placeholder={t('document.shapeText', 'Shape text')}
            className="h-7 w-40 text-xs"
            value={shape.text}
            onChange={(event) => patch({ text: event.target.value })}
          />
          {numberField(
            'document-shape-width',
            t('document.pictureWidth', 'Width (cm)'),
            shape.widthCm,
            0.1,
            0.3,
            40,
            (v) => patch({ widthCm: v }),
          )}
          {numberField(
            'document-shape-height',
            t('document.pictureHeight', 'Height (cm)'),
            shape.heightCm,
            0.1,
            0.3,
            40,
            (v) => patch({ heightCm: v }),
          )}
          {numberField(
            'document-shape-rotation',
            t('document.shapeRotation', 'Rotation°'),
            shape.rotation,
            5,
            0,
            359,
            (v) => patch({ rotation: v }),
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => patch({ flipH: !shape.flipH })}
          >
            {t('document.shapeFlipH', 'Flip H')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => patch({ flipV: !shape.flipV })}
          >
            {t('document.shapeFlipV', 'Flip V')}
          </Button>
          {selectField(
            'document-shape-fill-kind',
            t('document.shapeFill', 'Fill'),
            shape.fillKind,
            SHAPE_FILL_KINDS,
            (v) => patch({ fillKind: v as DocumentShape['fillKind'] }),
          )}
          {colourButton('fill', t('document.shapeFillColour', 'Fill colour'))}
          {shape.fillKind === 'gradient'
            ? colourButton('gradientTo', t('document.shapeGradientTo', 'Gradient to'))
            : null}
          {colourButton('outline', t('document.shapeOutline', 'Outline'))}
          {numberField(
            'document-shape-outline-width',
            t('document.shapeOutlineWidth', 'Outline pt'),
            shape.outlineWidthPt,
            0.25,
            0,
            12,
            (v) => patch({ outlineWidthPt: v }),
          )}
          {selectField(
            'document-shape-dash',
            t('document.shapeDash', 'Dash'),
            shape.outlineDash,
            SHAPE_OUTLINE_DASHES,
            (v) => patch({ outlineDash: v as DocumentShape['outlineDash'] }),
          )}
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={shape.arrowStart}
              onChange={(e) => patch({ arrowStart: e.target.checked })}
            />
            {t('document.shapeArrowStart', 'Arrow start')}
          </label>
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={shape.arrowEnd}
              onChange={(e) => patch({ arrowEnd: e.target.checked })}
            />
            {t('document.shapeArrowEnd', 'Arrow end')}
          </label>
          {selectField(
            'document-shape-effect',
            t('document.shapeEffect', 'Effect'),
            shape.effect,
            SHAPE_EFFECTS,
            (v) => patch({ effect: v as DocumentShape['effect'] }),
          )}
          {selectField(
            'document-shape-style',
            t('document.shapeStyle', 'Style'),
            shape.styleId,
            ['', ...SHAPE_STYLES.map((entry) => entry.id)],
            (v) => {
              editor
                .chain()
                .focus()
                .updateAttributes('documentShape', { shape: applyShapeStyle(shape, v) })
                .run();
            },
          )}
          <label
            htmlFor="document-shape-change"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.shapeChange', 'Change shape')}
            <select
              id="document-shape-change"
              className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
              value={shape.kind === 'shape' ? shape.shapeId : ''}
              onChange={(event) => {
                editor
                  .chain()
                  .focus()
                  .updateAttributes('documentShape', {
                    shape: changeShape(shape, event.target.value),
                  })
                  .run();
              }}
            >
              {shape.kind === 'icon' ? <option value="">{shape.shapeId}</option> : null}
              {SHAPE_CATALOGUE.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.id}
                </option>
              ))}
            </select>
          </label>
          {selectField(
            'document-shape-direction',
            t('document.shapeTextDirection', 'Text direction'),
            shape.textDirection,
            ['horizontal', 'vertical'],
            (v) => patch({ textDirection: v as DocumentShape['textDirection'] }),
          )}
          {selectField(
            'document-shape-align',
            t('document.shapeTextAlign', 'Text align'),
            shape.textAlign,
            ['left', 'center', 'right'],
            (v) => patch({ textAlign: v as DocumentShape['textAlign'] }),
          )}
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={shape.autofit}
              onChange={(e) => patch({ autofit: e.target.checked })}
            />
            {t('document.shapeAutofit', 'Autofit text')}
          </label>
          {numberField(
            'document-shape-margin',
            t('document.shapeMargin', 'Margin (cm)'),
            shape.marginCm,
            0.05,
            0,
            2,
            (v) => patch({ marginCm: v }),
          )}
          <Input
            aria-label={t('document.pictureAltText', 'Alt text')}
            placeholder={t('document.pictureAltText', 'Alt text')}
            className="h-7 w-32 text-xs"
            value={shape.altText}
            onChange={(event) => patch({ altText: event.target.value })}
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => editor.chain().focus().deleteSelection().run()}
          >
            {t('document.shapeDelete', 'Delete shape')}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t(
            'document.shapeSelectHint',
            'Insert a shape, or select one in the document to format it.',
          )}
        </p>
      )}
    </div>
  );
}
