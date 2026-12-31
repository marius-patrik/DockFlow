import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import type { PageSetup } from '@dockflow/lib/document-types';
import type { Editor } from '@tiptap/react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { alignRects } from '../../functions/align-rects';
import { applyPositionPreset } from '../../functions/apply-position-preset';
import {
  type AlignMode,
  type AlignTarget,
  ARRANGE_NODE_KINDS,
  ARRANGE_WRAPS,
  type ObjectArrange,
  type ObjectRect,
  POSITION_PRESETS,
  WRAP_SIDES,
  type ZOrderMove,
} from '../../functions/arrange';
import { collectDocumentObjects } from '../../functions/collect-document-objects';
import { distributeRects } from '../../functions/distribute-rects';
import { flipArrange } from '../../functions/flip-arrange';
import { groupObjects } from '../../functions/group-objects';
import { isDefaultArrange } from '../../functions/is-default-arrange';
import { resolveLayout } from '../../functions/layout';
import { moveZOrder } from '../../functions/move-z-order';
import { normalizeObjectArrange } from '../../functions/normalize-object-arrange';
import { rotateArrange } from '../../functions/rotate-arrange';

/**
 * Arrange section of the Layout bar (.agents/requirements/document-arrange.md):
 * Position presets + More Layout Options, Wrap Text, Selection pane
 * with z-order, Align/Distribute, Group, Rotate, Size and Anchor —
 * one shared engine for pictures, shapes, drawings, charts,
 * SmartArt, tables and text boxes.
 */

interface LocatedObject {
  index: number;
  pos: number;
  typeName: string;
  attrs: Record<string, unknown>;
}

function locateObjects(editor: Editor): LocatedObject[] {
  const located: LocatedObject[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (ARRANGE_NODE_KINDS[node.type.name]) {
      located.push({ index: located.length, pos, typeName: node.type.name, attrs: node.attrs });
      if (node.type.name === 'table') return false;
    }
    return true;
  });
  return located;
}

function modelSize(attrs: Record<string, unknown>, arrange: ObjectArrange) {
  const model = (attrs.shape ??
    attrs.drawing ??
    attrs.chart ??
    attrs.smartart ??
    attrs.pictureFormat) as Record<string, unknown> | undefined;
  return {
    widthCm: arrange.widthCm ?? (typeof model?.widthCm === 'number' ? model.widthCm : 8),
    heightCm: arrange.heightCm ?? (typeof model?.heightCm === 'number' ? model.heightCm : 5),
  };
}

export function DocumentArrangeBar({
  editor,
  pageSetup,
}: {
  editor: Editor;
  pageSetup: PageSetup;
}) {
  const { t } = useTranslation();
  const [revision, setRevision] = useState(0);
  const [checked, setChecked] = useState<number[]>([]);
  const [alignTarget, setAlignTarget] = useState<AlignTarget>('selected');
  const [lastGroupId, setLastGroupId] = useState<string | null>(null);
  const [wrapPointText, setWrapPointText] = useState('');

  const objects = useMemo(() => {
    void [revision]; // trigger only: revision bumps after every write so the pane re-reads the doc
    return collectDocumentObjects(editor.getJSON());
  }, [editor, revision]);
  const located = locateObjects(editor);
  const { from } = editor.state.selection;
  const selected =
    located.find((object) => object.pos === from) ??
    [...located].reverse().find((object) => object.pos <= from) ??
    located[0];
  const current = selected ? objects[selected.index] : undefined;
  const arrange = current?.arrange ?? normalizeObjectArrange(null);
  const layout = resolveLayout(pageSetup);

  const writeArranges = (updates: Map<number, ObjectArrange>) => {
    const { state, view } = editor;
    const tr = state.tr;
    for (const object of located) {
      const next = updates.get(object.index);
      if (!next) continue;
      tr.setNodeMarkup(object.pos, undefined, {
        ...object.attrs,
        arrange: isDefaultArrange(next) ? null : next,
      });
    }
    view.dispatch(tr);
    setRevision((value) => value + 1);
  };
  const patchCurrent = (patch: Partial<ObjectArrange>) => {
    if (!selected) return;
    writeArranges(new Map([[selected.index, normalizeObjectArrange({ ...arrange, ...patch })]]));
  };
  const targets = checked.length > 0 ? checked : selected ? [selected.index] : [];

  const rectsFor = (indexes: number[]): ObjectRect[] =>
    indexes.flatMap((index) => {
      const object = objects[index];
      const at = located[index];
      if (!object || !at) return [];
      const size = modelSize(at.attrs, object.arrange);
      return [
        {
          index,
          xCm: object.arrange.horizontal.offsetCm,
          yCm: object.arrange.vertical.offsetCm,
          ...size,
        },
      ];
    });
  const applyRectPositions = (positions: Map<number, { xCm: number; yCm: number }>) => {
    const updates = new Map<number, ObjectArrange>();
    for (const [index, position] of positions) {
      const object = objects[index];
      if (!object) continue;
      updates.set(
        index,
        normalizeObjectArrange({
          ...object.arrange,
          wrap: object.arrange.wrap === 'inline' ? 'square' : object.arrange.wrap,
          horizontal: { relativeTo: 'margin', align: 'left', offsetCm: position.xCm },
          vertical: { relativeTo: 'margin', align: 'top', offsetCm: position.yCm },
        }),
      );
    }
    writeArranges(updates);
  };

  const smallButton = (label: string, onClick: () => void, pressed = false) => (
    <Button
      size="sm"
      variant={pressed ? 'secondary' : 'ghost'}
      className="h-6 px-2 text-xs"
      aria-pressed={pressed}
      onClick={onClick}
    >
      {label}
    </Button>
  );
  const numberField = (
    id: string,
    label: string,
    value: number,
    onChange: (value: number) => void,
    bounds: { min?: number; max?: number } = {},
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        min={bounds.min ?? -50}
        max={bounds.max ?? 100}
        step={0.1}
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
    options: Array<[string, string]>,
    onChange: (value: string) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <ChoiceSelect
        id={id}
        className="h-7 rounded-md border bg-background px-1 text-xs text-foreground"
        value={value}
        onValueChange={(event) => onChange(event)}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );
  const toggle = (label: string, value: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      <Checkbox checked={value} onCheckedChange={(e) => onChange(e)} />
      {label}
    </label>
  );

  if (!current) {
    return (
      <p className="mt-2 text-xs text-muted-foreground">
        {t('document.arrangeEmpty', 'Insert a picture, shape, chart or table to arrange it.')}
      </p>
    );
  }

  const zMove = (move: ZOrderMove) => {
    if (!selected) return;
    const arranges = moveZOrder(objects, selected.index, move);
    writeArranges(new Map(arranges.map((next, index) => [index, next])));
  };
  const group = (mode: 'group' | 'ungroup' | 'regroup') => {
    const result = groupObjects(objects, targets, mode, lastGroupId);
    if (mode !== 'ungroup') setLastGroupId(result.groupId);
    writeArranges(new Map(result.arranges.map((next, index) => [index, next])));
  };

  return (
    <div className="mt-2 space-y-2" data-testid="document-arrange-bar">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{current.name}</span>
        {selectField(
          'arrange-position',
          t('document.arrangePosition', 'Position'),
          '',
          [
            ['', t('document.arrangePositionCustom', 'Custom')],
            ...POSITION_PRESETS.map(
              (preset) =>
                [preset.id, t(`document.arrangePositionPreset.${preset.id}`, preset.id)] as [
                  string,
                  string,
                ],
            ),
          ],
          (value) => {
            if (value && selected) {
              writeArranges(new Map([[selected.index, applyPositionPreset(arrange, value)]]));
            }
          },
        )}
        {selectField(
          'arrange-wrap',
          t('document.arrangeWrap', 'Wrap text'),
          arrange.wrap,
          ARRANGE_WRAPS.map((wrap) => [wrap, t(`document.arrangeWrapMode.${wrap}`, wrap)]),
          (value) => patchCurrent({ wrap: value as ObjectArrange['wrap'] }),
        )}
        {selectField(
          'arrange-wrap-side',
          t('document.arrangeWrapSide', 'Wrap side'),
          arrange.wrapSide,
          WRAP_SIDES.map((side) => [side, t(`document.arrangeWrapSideMode.${side}`, side)]),
          (value) => patchCurrent({ wrapSide: value as ObjectArrange['wrapSide'] }),
        )}
        {smallButton(t('document.arrangeBringFront', 'Bring to front'), () => zMove('front'))}
        {smallButton(t('document.arrangeBringForward', 'Bring forward'), () => zMove('forward'))}
        {smallButton(t('document.arrangeSendBackward', 'Send backward'), () => zMove('backward'))}
        {smallButton(t('document.arrangeSendBack', 'Send to back'), () => zMove('back'))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {selectField(
          'arrange-h-relative',
          t('document.arrangeHorizontal', 'Horizontal'),
          arrange.horizontal.relativeTo,
          (['margin', 'page', 'column', 'character'] as const).map((value) => [
            value,
            t(`document.arrangeRelative.${value}`, value),
          ]),
          (value) =>
            patchCurrent({
              horizontal: {
                ...arrange.horizontal,
                relativeTo: value as ObjectArrange['horizontal']['relativeTo'],
              },
            }),
        )}
        {selectField(
          'arrange-h-align',
          t('document.arrangeAlign', 'Align'),
          arrange.horizontal.align,
          (['left', 'centre', 'right', 'inside', 'outside'] as const).map((value) => [
            value,
            t(`document.arrangeAlignMode.${value}`, value),
          ]),
          (value) =>
            patchCurrent({
              horizontal: {
                ...arrange.horizontal,
                align: value as ObjectArrange['horizontal']['align'],
              },
            }),
        )}
        {numberField(
          'arrange-h-offset',
          t('document.arrangeOffsetCm', 'Offset (cm)'),
          arrange.horizontal.offsetCm,
          (value) => patchCurrent({ horizontal: { ...arrange.horizontal, offsetCm: value } }),
        )}
        {selectField(
          'arrange-v-relative',
          t('document.arrangeVertical', 'Vertical'),
          arrange.vertical.relativeTo,
          (['margin', 'page', 'paragraph', 'line'] as const).map((value) => [
            value,
            t(`document.arrangeRelative.${value}`, value),
          ]),
          (value) =>
            patchCurrent({
              vertical: {
                ...arrange.vertical,
                relativeTo: value as ObjectArrange['vertical']['relativeTo'],
              },
            }),
        )}
        {selectField(
          'arrange-v-align',
          t('document.arrangeAlign', 'Align'),
          arrange.vertical.align,
          (['top', 'centre', 'bottom', 'inside', 'outside'] as const).map((value) => [
            value,
            t(`document.arrangeAlignMode.${value}`, value),
          ]),
          (value) =>
            patchCurrent({
              vertical: { ...arrange.vertical, align: value as ObjectArrange['vertical']['align'] },
            }),
        )}
        {numberField(
          'arrange-v-offset',
          t('document.arrangeOffsetCm', 'Offset (cm)'),
          arrange.vertical.offsetCm,
          (value) => patchCurrent({ vertical: { ...arrange.vertical, offsetCm: value } }),
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">
          {t('document.arrangeDistance', 'Distance from text (cm)')}
        </span>
        {(['top', 'bottom', 'left', 'right'] as const).map((side) =>
          numberField(
            `arrange-distance-${side}`,
            t(`document.arrangeAlignMode.${side}`, side),
            arrange.distanceCm[side],
            (value) => patchCurrent({ distanceCm: { ...arrange.distanceCm, [side]: value } }),
            { min: 0, max: 10 },
          ),
        )}
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          {t('document.arrangeWrapPoints', 'Wrap points (x,y;…)')}
          <Input
            className="h-7 w-44 rounded-md border bg-background px-1 text-xs text-foreground"
            value={wrapPointText}
            placeholder={arrange.wrapPoints.map((p) => `${p.x},${p.y}`).join(';')}
            aria-label="Wrap points"
            onChange={(event) => setWrapPointText(event.target.value)}
          />
        </label>
        {smallButton(t('document.arrangeWrapPointsApply', 'Apply points'), () => {
          const points = wrapPointText
            .split(';')
            .map((pair) => pair.split(',').map(Number))
            .filter((pair) => pair.length === 2 && pair.every(Number.isFinite))
            .flatMap(([x, y]) => (x === undefined || y === undefined ? [] : [{ x, y }]));
          patchCurrent({ wrapPoints: points });
        })}
        {smallButton(t('document.arrangeWrapPointsReset', 'Reset points'), () =>
          patchCurrent({ wrapPoints: [] }),
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {selectField(
          'arrange-align-target',
          t('document.arrangeAlignTo', 'Align to'),
          alignTarget,
          (['selected', 'page', 'margin'] as const).map((value) => [
            value,
            t(`document.arrangeAlignTarget.${value}`, value),
          ]),
          (value) => setAlignTarget(value as AlignTarget),
        )}
        {(['left', 'centre', 'right', 'top', 'middle', 'bottom'] as AlignMode[]).map((mode) =>
          smallButton(t(`document.arrangeAlignMode.${mode}`, mode), () =>
            applyRectPositions(
              alignRects(rectsFor(targets), mode, alignTarget, {
                widthCm: layout.widthCm,
                heightCm: layout.heightCm,
                marginCm: pageSetup.marginCm,
              }),
            ),
          ),
        )}
        {smallButton(t('document.arrangeDistributeH', 'Distribute horizontally'), () =>
          applyRectPositions(distributeRects(rectsFor(targets), 'horizontal')),
        )}
        {smallButton(t('document.arrangeDistributeV', 'Distribute vertically'), () =>
          applyRectPositions(distributeRects(rectsFor(targets), 'vertical')),
        )}
        {smallButton(t('document.arrangeGroup', 'Group'), () => group('group'))}
        {smallButton(t('document.arrangeUngroup', 'Ungroup'), () => group('ungroup'))}
        {smallButton(t('document.arrangeRegroup', 'Regroup'), () => group('regroup'))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {smallButton(t('document.arrangeRotateLeft', 'Rotate left 90°'), () =>
          patchCurrent(rotateArrange(arrange, -90)),
        )}
        {smallButton(t('document.arrangeRotateRight', 'Rotate right 90°'), () =>
          patchCurrent(rotateArrange(arrange, 90)),
        )}
        {numberField(
          'arrange-rotation',
          t('document.arrangeRotation', 'Rotation (°)'),
          arrange.rotation,
          (value) => patchCurrent({ rotation: value }),
          { min: 0, max: 360 },
        )}
        {smallButton(
          t('document.arrangeFlipH', 'Flip horizontal'),
          () => patchCurrent(flipArrange(arrange, 'horizontal')),
          arrange.flipH,
        )}
        {smallButton(
          t('document.arrangeFlipV', 'Flip vertical'),
          () => patchCurrent(flipArrange(arrange, 'vertical')),
          arrange.flipV,
        )}
        {numberField(
          'arrange-width',
          t('document.arrangeWidthCm', 'Width (cm)'),
          arrange.widthCm ?? 0,
          (value) => patchCurrent({ widthCm: value > 0 ? value : null }),
          { min: 0 },
        )}
        {numberField(
          'arrange-height',
          t('document.arrangeHeightCm', 'Height (cm)'),
          arrange.heightCm ?? 0,
          (value) => patchCurrent({ heightCm: value > 0 ? value : null }),
          { min: 0 },
        )}
        {toggle(t('document.arrangeLockAspect', 'Lock aspect ratio'), arrange.lockAspect, (value) =>
          patchCurrent({ lockAspect: value }),
        )}
        {numberField(
          'arrange-relative-width',
          t('document.arrangeRelativeWidth', 'Relative width (%)'),
          arrange.relativeWidth?.percent ?? 0,
          (value) =>
            patchCurrent({
              relativeWidth:
                value > 0
                  ? { percent: value, relativeTo: arrange.relativeWidth?.relativeTo ?? 'margin' }
                  : null,
            }),
          { min: 0, max: 500 },
        )}
        {toggle(
          t('document.arrangeMoveWithText', 'Move with text'),
          arrange.moveWithText,
          (value) => patchCurrent({ moveWithText: value }),
        )}
        {toggle(t('document.arrangeLockAnchor', 'Lock anchor'), arrange.lockAnchor, (value) =>
          patchCurrent({ lockAnchor: value }),
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">
          {t('document.arrangeSelectionPane', 'Selection pane')}
        </span>
        {[...objects]
          .sort((a, b) => b.arrange.zOrder - a.arrange.zOrder || b.index - a.index)
          .map((object) => (
            <span key={object.index} className="flex items-center gap-1 text-xs">
              <Checkbox
                aria-label={object.name}
                checked={checked.includes(object.index)}
                onCheckedChange={(event) =>
                  setChecked((value) =>
                    event
                      ? [...value, object.index]
                      : value.filter((index) => index !== object.index),
                  )
                }
              />
              <Button
                variant="plain"
                size="none"
                type="button"
                className="underline-offset-2 hover:underline"
                onClick={() => {
                  const at = located[object.index];
                  if (at) editor.chain().focus().setNodeSelection(at.pos).run();
                  setRevision((value) => value + 1);
                }}
              >
                {object.name}
                {object.arrange.groupId ? ` (${object.arrange.groupId})` : ''}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={`${t('document.arrangeToggleVisible', 'Show/hide')} ${object.name}`}
                onClick={() =>
                  writeArranges(
                    new Map([
                      [
                        object.index,
                        normalizeObjectArrange({
                          ...object.arrange,
                          hidden: !object.arrange.hidden,
                        }),
                      ],
                    ]),
                  )
                }
              >
                {object.arrange.hidden ? '○' : '●'}
              </Button>
            </span>
          ))}
      </div>
    </div>
  );
}
