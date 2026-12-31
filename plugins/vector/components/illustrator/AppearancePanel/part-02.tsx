/** Part 2 of 3 — split from ../AppearancePanel.tsx; entry re-exports all parts. */

import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useState } from 'react';

import { addAppearanceItem } from '../../../functions/illustrator/add-appearance-item';
import { allGraphicStyles } from '../../../functions/illustrator/all-graphic-styles';
import { appearanceRows } from '../../../functions/illustrator/appearance-rows';
import type { AppearanceTargetKind } from '../../../functions/illustrator/appearance-stack';
import { appearanceTarget } from '../../../functions/illustrator/appearance-target';
import { basicAppearance } from '../../../functions/illustrator/basic-appearance';
import { breakGraphicStyleLink } from '../../../functions/illustrator/break-graphic-style-link';
import { clearAppearance } from '../../../functions/illustrator/clear-appearance';
import { duplicateAppearanceRow } from '../../../functions/illustrator/duplicate-appearance-row';
import type {
  Appearance,
  BlendMode,
  VectorDocument,
  VectorNode,
} from '../../../functions/illustrator/model';
import { moveAppearanceRow } from '../../../functions/illustrator/move-appearance-row';
import { removeAppearanceRow } from '../../../functions/illustrator/remove-appearance-row';
import { reorderAppearanceRow } from '../../../functions/illustrator/reorder-appearance-row';
import { setAppearanceTarget } from '../../../functions/illustrator/set-appearance-target';
import { setDefaultAppearance } from '../../../functions/illustrator/set-default-appearance';
import { updateAppearanceItem } from '../../../functions/illustrator/update-appearance-item';
import { PaintEditor } from './paint-editor';
import { PaintPreview } from './paint-preview';
import { BLEND_MODES } from './part-01';
import { StrokeEditor } from './stroke-editor';

export function AppearanceStack({
  doc,
  node,
  onAppearance,
  onDoc,
  onEditEffect,
}: {
  doc: VectorDocument;
  node: VectorNode;
  onAppearance: (appearance: Appearance) => void;
  onDoc: (doc: VectorDocument) => void;
  onEditEffect: () => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [targetKind, setTargetKind] = useState<AppearanceTargetKind>('object');
  const [filter, setFilter] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const target =
    appearanceTarget(doc, node.id, targetKind) ?? appearanceTarget(doc, node.id, 'object');
  const appearance = target?.appearance ?? node.appearance;
  const apply = (next: Appearance) => {
    if (!target || target.kind === 'object') onAppearance(next);
    else onDoc(setAppearanceTarget(doc, target, next));
  };
  const rows = appearanceRows(appearance).filter(
    (row) => !filter || row.label.toLowerCase().includes(filter.toLowerCase()),
  );
  const linkedStyle = appearance.graphicStyleId
    ? allGraphicStyles(doc).find((style) => style.id === appearance.graphicStyleId)
    : undefined;
  const dropOnRow = (event: React.DragEvent, toIndex: number) => {
    event.preventDefault();
    if (!dragId) return;
    if (event.altKey) {
      const before = new Set(appearanceRows(appearance).map((row) => row.id));
      const duplicated = duplicateAppearanceRow(appearance, dragId);
      const copy = appearanceRows(duplicated).find((row) => !before.has(row.id));
      apply(copy ? reorderAppearanceRow(duplicated, copy.id, toIndex) : duplicated);
    } else {
      apply(reorderAppearanceRow(appearance, dragId, toIndex));
    }
    setDragId(null);
  };
  const rowKeyDown = (event: React.KeyboardEvent, rowId: string, type: string) => {
    const rowEl = event.currentTarget as HTMLElement;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      if (event.altKey && type !== 'opacity') {
        apply(moveAppearanceRow(appearance, rowId, delta as -1 | 1));
      } else {
        const siblings = [
          ...(rowEl.parentElement?.querySelectorAll<HTMLElement>('[data-appearance-row]') ?? []),
        ];
        siblings[siblings.indexOf(rowEl) + delta]?.focus();
      }
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && type !== 'opacity') {
      event.preventDefault();
      apply(removeAppearanceRow(appearance, rowId));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (type === 'effect') onEditEffect();
      else if (type === 'item') setExpandedId(expandedId === rowId ? null : rowId);
    }
  };
  return (
    <div className="space-y-2 p-2">
      <fieldset className="flex items-center gap-1" aria-label="Appearance target">
        {(['object', 'group', 'layer'] as AppearanceTargetKind[]).map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant={targetKind === kind ? 'default' : 'outline'}
            className="h-7 flex-1 px-1 text-xs capitalize"
            aria-pressed={targetKind === kind}
            disabled={kind === 'group' && !appearanceTarget(doc, node.id, 'group')}
            onClick={() => setTargetKind(kind)}
          >
            {kind}
          </Button>
        ))}
      </fieldset>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Target: {target?.label ?? node.name}
        {linkedStyle ? ` · style “${linkedStyle.name}”` : ''}
      </p>
      {linkedStyle && target?.kind === 'object' && (
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => onDoc(breakGraphicStyleLink(doc, node.id))}
        >
          Break link to style
        </Button>
      )}
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => apply(addAppearanceItem(appearance, 'fill'))}
        >
          Add fill
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => apply(addAppearanceItem(appearance, 'stroke'))}
        >
          Add stroke
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => apply(basicAppearance(appearance))}
        >
          Basic
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => apply(clearAppearance())}
        >
          Clear
        </Button>
      </div>
      <Input
        value={filter}
        placeholder="Filter appearance rows…"
        aria-label="Filter appearance rows"
        className="h-7 text-xs"
        onChange={(event) => setFilter(event.target.value)}
      />
      {appearance.items.length === 0 && (appearance.effects ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">No appearance. Add a fill or stroke.</p>
      )}
      <div className="space-y-1" role="listbox" aria-label="Appearance stack, top row paints last">
        {rows.map((row, index) => {
          if (row.type === 'opacity') {
            return (
              <div
                key={row.id}
                data-appearance-row
                tabIndex={0}
                role="option"
                aria-selected={false}
                aria-label={`${row.label}. Arrow keys move between rows.`}
                className="rounded border p-1 outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring"
                onKeyDown={(event) => rowKeyDown(event, row.id, row.type)}
              >
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  Opacity
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(appearance.opacity * 100)}
                    aria-label="Object opacity"
                    className="flex-1"
                    onChange={(event) =>
                      apply({ ...appearance, opacity: Number(event.target.value) / 100 })
                    }
                  />
                  {Math.round(appearance.opacity * 100)}%
                </label>
              </div>
            );
          }
          if (row.type === 'effect') {
            const effect = (appearance.effects ?? []).find((entry) => entry.id === row.id);
            if (!effect) return null;
            return (
              <div
                key={row.id}
                data-appearance-row
                tabIndex={0}
                role="option"
                aria-selected={false}
                aria-label={`${row.label} effect. Enter re-edits, Alt plus arrows reorder, Delete removes. Drag to reorder, Alt-drag duplicates.`}
                draggable
                onDragStart={() => setDragId(row.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => dropOnRow(event, index)}
                onKeyDown={(event) => rowKeyDown(event, row.id, row.type)}
                className="flex items-center gap-1 rounded border p-1 outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring"
              >
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="min-w-0 flex-1 truncate text-start text-sm"
                  aria-label={`Re-edit ${row.label}`}
                  onClick={onEditEffect}
                >
                  {row.label}
                  {effect.kind === 'warp' ? ` (${effect.style})` : ''}
                </Button>
                <Tip content={effect.visible ? 'Hide effect' : 'Show effect'}>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label={effect.visible ? 'Hide effect' : 'Show effect'}
                    onClick={() =>
                      apply({
                        ...appearance,
                        effects: (appearance.effects ?? []).map((entry) =>
                          entry.id === effect.id ? { ...entry, visible: !entry.visible } : entry,
                        ),
                      })
                    }
                  >
                    {effect.visible ? '◉' : '○'}
                  </Button>
                </Tip>
                <Tip content="Duplicate effect">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Duplicate effect"
                    onClick={() => apply(duplicateAppearanceRow(appearance, row.id))}
                  >
                    ⧉
                  </Button>
                </Tip>
                <Tip content="Delete effect" consequence="The effect leaves this appearance stack.">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Delete effect"
                    onClick={() => apply(removeAppearanceRow(appearance, row.id))}
                  >
                    ✕
                  </Button>
                </Tip>
              </div>
            );
          }
          const item = appearance.items.find((entry) => entry.id === row.id);
          if (!item) return null;
          return (
            <div
              key={item.id}
              data-appearance-row
              tabIndex={0}
              role="option"
              aria-selected={expandedId === item.id}
              aria-label={`${row.label}. Enter expands, Alt plus arrows reorder, Delete removes. Drag to reorder, Alt-drag duplicates.`}
              draggable
              onDragStart={() => setDragId(item.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => dropOnRow(event, index)}
              onKeyDown={(event) => rowKeyDown(event, item.id, 'item')}
              className="rounded border outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring"
            >
              <div className="flex items-center gap-1 p-1">
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-start text-sm capitalize"
                  aria-expanded={expandedId === item.id}
                  onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                >
                  <PaintPreview paint={item.paint} swatches={doc.swatches} />
                  <span className="truncate">
                    {item.kind}
                    {item.kind === 'stroke' && item.stroke ? ` ${item.stroke.weight}pt` : ''} ·{' '}
                    {item.paint.type}
                    {item.brushId ? ' · brush' : ''}
                  </span>
                </Button>
                <Tip content={item.visible ? 'Hide item' : 'Show item'}>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label={item.visible ? 'Hide appearance item' : 'Show appearance item'}
                    onClick={() =>
                      apply(updateAppearanceItem(appearance, item.id, { visible: !item.visible }))
                    }
                  >
                    {item.visible ? '◉' : '○'}
                  </Button>
                </Tip>
                <Tip content="Move up">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Move appearance item up"
                    onClick={() => apply(moveAppearanceRow(appearance, item.id, -1))}
                  >
                    ↑
                  </Button>
                </Tip>
                <Tip content="Move down">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Move appearance item down"
                    onClick={() => apply(moveAppearanceRow(appearance, item.id, 1))}
                  >
                    ↓
                  </Button>
                </Tip>
                <Tip content="Duplicate">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Duplicate appearance item"
                    onClick={() => apply(duplicateAppearanceRow(appearance, item.id))}
                  >
                    ⧉
                  </Button>
                </Tip>
                <Tip
                  content="Delete appearance item"
                  consequence="The item leaves this appearance stack."
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-label="Delete appearance item"
                    onClick={() => apply(removeAppearanceRow(appearance, item.id))}
                  >
                    ×
                  </Button>
                </Tip>
              </div>
              {expandedId === item.id && (
                <div className="space-y-2 border-t p-2">
                  <PaintEditor
                    paint={item.paint}
                    isStroke={item.kind === 'stroke'}
                    swatches={doc.swatches}
                    onChange={(paint) =>
                      apply(updateAppearanceItem(appearance, item.id, { paint }))
                    }
                  />
                  <div className="flex items-center gap-2">
                    <label className="flex flex-1 items-center gap-2 text-xs text-muted-foreground">
                      Opacity
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(item.opacity * 100)}
                        aria-label="Item opacity"
                        className="flex-1"
                        onChange={(event) =>
                          apply(
                            updateAppearanceItem(appearance, item.id, {
                              opacity: Number(event.target.value) / 100,
                            }),
                          )
                        }
                      />
                      {Math.round(item.opacity * 100)}%
                    </label>
                    <ChoiceSelect
                      className="h-7 rounded border bg-background px-1 text-xs capitalize"
                      aria-label="Blend mode"
                      value={item.blendMode}
                      onValueChange={(event) =>
                        apply(
                          updateAppearanceItem(appearance, item.id, {
                            blendMode: event as BlendMode,
                          }),
                        )
                      }
                    >
                      {BLEND_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </ChoiceSelect>
                  </div>
                  {item.kind === 'stroke' && (
                    <StrokeEditor
                      doc={doc}
                      item={item}
                      onChange={(next) => apply(updateAppearanceItem(appearance, item.id, next))}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1 border-t pt-2">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => onDoc(setDefaultAppearance(doc, appearance))}
        >
          Set as default for new art
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          disabled={!doc.defaultAppearance}
          onClick={() => onDoc(setDefaultAppearance(doc, null))}
        >
          Reset default appearance
        </Button>
      </div>
      <p className="text-caption text-muted-foreground">
        Drag rows to restack (Alt-drag duplicates). Group/layer fills and strokes paint over the
        contained artwork.
      </p>
    </div>
  );
}
