import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { clipboardToText } from '@/lib/kicad/clipboard-to-text';
import { copyToClipboard } from '@/lib/kicad/copy-to-clipboard';
import { cutToClipboard } from '@/lib/kicad/cut-to-clipboard';
import { parseClipboardText } from '@/lib/kicad/parse-clipboard-text';
import { pasteClipboard } from '@/lib/kicad/paste-clipboard';
import type { Schematic } from '@/lib/kicad/schematic';
import type { PasteAnnotation } from '@/lib/kicad/schematic-clipboard';
import {
  alignSelection,
  applyInspectorEdit,
  copySelection,
  deleteSelection,
  distributeSelection,
  findInSchematic,
  inspectItem,
  mirrorSelection,
  replaceFieldValues,
  rotateSelection,
  type SchematicItemKind,
} from '@/lib/kicad/schematic-editor';
import { fetchSchematicClipboard } from './fetch-schematic-clipboard';
import { stashSchematicClipboard } from './stash-schematic-clipboard';

interface Props {
  schematic: Schematic;
  selectionIds: string[];
  primaryId: string | null;
  historyLabel: string;
  canUndo: boolean;
  canRedo: boolean;
  onSelect: (ids: string[], primary: string | null) => void;
  onCommit: (label: string, next: Schematic) => void;
  onUndo: () => void;
  onRedo: () => void;
  onCentre: (x: number, y: number) => void;
  onZoomPreset: (preset: 'fitSheet' | 'fitSelection' | 'actualSize') => void;
  onFilterChange: (filter: SchematicItemKind[]) => void;
  cursor: [number, number];
  accountKey: string;
  pasteAnnotation: PasteAnnotation;
  onPasteAnnotationChange: (annotation: PasteAnnotation) => void;
}

const FILTERS: Array<{ kind: SchematicItemKind; label: string }> = [
  { kind: 'symbol', label: 'Symbols' },
  { kind: 'wire', label: 'Wires' },
  { kind: 'label', label: 'Labels' },
];

/**
 * Schematic edit section (slice 26): find + replace, selection filter,
 * block operations, align/distribute, inspector, named undo/redo and
 * zoom presets. All operations run the shared schematic-editor engine.
 */
export function SchematicEditSection(props: Props) {
  const { t } = useTranslation();
  const { schematic, selectionIds, primaryId } = props;
  const [findQuery, setFindQuery] = useState('');
  const [replaceField, setReplaceField] = useState('Value');
  const [replaceFind, setReplaceFind] = useState('');
  const [replaceWith, setReplaceWith] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<SchematicItemKind[]>([]);
  const hits = useMemo(
    () => (findQuery.trim() ? findInSchematic(schematic, findQuery).slice(0, 8) : []),
    [schematic, findQuery],
  );
  const rows = useMemo(
    () => (primaryId ? inspectItem(schematic, primaryId) : []),
    [schematic, primaryId],
  );
  const toggleFilter = (kind: SchematicItemKind) => {
    const next = filter.includes(kind)
      ? filter.filter((entry) => entry !== kind)
      : [...filter, kind];
    setFilter(next);
    props.onFilterChange(next);
  };
  const block = (label: string, next: Schematic, nextSelection?: string[]) => {
    props.onCommit(label, next);
    if (nextSelection) props.onSelect(nextSelection, nextSelection[0] ?? null);
  };
  const copySelectionToClipboard = (cut: boolean) => {
    if (selectionIds.length === 0) return;
    if (cut) {
      const result = cutToClipboard(schematic, selectionIds);
      stashSchematicClipboard(props.accountKey, clipboardToText(result.payload));
      block('Cut selection', result.schematic, []);
      setMessage(t('pcbClipboard.cutDone', { count: result.counts.total }));
    } else {
      const result = copyToClipboard(schematic, selectionIds);
      stashSchematicClipboard(props.accountKey, clipboardToText(result.payload));
      setMessage(t('pcbClipboard.copied', { count: result.counts.total }));
    }
  };
  const pasteFromClipboard = async () => {
    const text = await fetchSchematicClipboard(props.accountKey);
    const payload = text ? parseClipboardText(text) : null;
    if (!payload) {
      setMessage(t('pcbClipboard.empty'));
      return;
    }
    const result = pasteClipboard(schematic, payload, {
      annotation: props.pasteAnnotation,
      at: props.cursor,
    });
    block('Paste', result.schematic, result.newUuids);
    setMessage(
      [t('pcbClipboard.pasted', { count: result.counts.total }), ...result.warnings].join(' · '),
    );
  };

  return (
    <div className="flex flex-col gap-2 border-t pt-2 text-xs">
      <div className="flex items-center gap-1">
        <Button size="sm" variant="outline" disabled={!props.canUndo} onClick={props.onUndo}>
          Undo
        </Button>
        <Button size="sm" variant="outline" disabled={!props.canRedo} onClick={props.onRedo}>
          Redo
        </Button>
        <Tip content={props.historyLabel}>
          <span className="min-w-0 truncate text-muted-foreground">{props.historyLabel}</span>
        </Tip>
      </div>
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" onClick={() => props.onZoomPreset('fitSheet')}>
          Fit sheet
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={selectionIds.length === 0}
          onClick={() => props.onZoomPreset('fitSelection')}
        >
          Fit selection
        </Button>
        <Button size="sm" variant="ghost" onClick={() => props.onZoomPreset('actualSize')}>
          100%
        </Button>
      </div>
      <Input
        value={findQuery}
        onChange={(event) => setFindQuery(event.target.value)}
        placeholder="Find reference, value, field, label, net…"
        aria-label="Find in schematic"
      />
      {hits.map((hit) => (
        <Button
          variant="ghost"
          size="default"
          key={`${hit.kind}-${hit.uuid}-${hit.matchedField}`}
          type="button"
          className="rounded-md px-2 py-1 text-start hover:bg-accent"
          onClick={() => {
            props.onSelect([hit.uuid], hit.uuid);
            props.onCentre(hit.x, hit.y);
          }}
        >
          <span className="font-medium">{hit.label}</span>{' '}
          <span className="text-muted-foreground">
            {hit.matchedField}: {hit.matchedValue}
          </span>
        </Button>
      ))}
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-muted-foreground">Box select:</span>
        {FILTERS.map(({ kind, label }) => (
          <Button
            key={kind}
            size="sm"
            variant={filter.includes(kind) ? 'default' : 'ghost'}
            aria-pressed={filter.includes(kind)}
            onClick={() => toggleFilter(kind)}
          >
            {label}
          </Button>
        ))}
      </div>
      <p className="text-muted-foreground">
        {selectionIds.length} selected · shift-click adds · drag box right = contain, left =
        intersect
      </p>
      <div className="flex flex-col gap-1">
        <p className="font-medium">{t('pcbClipboard.title')}</p>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={selectionIds.length === 0}
            onClick={() => copySelectionToClipboard(false)}
          >
            {t('pcbClipboard.copy')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={selectionIds.length === 0}
            onClick={() => copySelectionToClipboard(true)}
          >
            {t('pcbClipboard.cut')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void pasteFromClipboard()}>
            {t('pcbClipboard.paste')}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-muted-foreground">{t('pcbClipboard.pasteSpecial')}</span>
          <Button
            size="sm"
            variant={props.pasteAnnotation === 'reannotate' ? 'default' : 'ghost'}
            aria-pressed={props.pasteAnnotation === 'reannotate'}
            onClick={() => props.onPasteAnnotationChange('reannotate')}
          >
            {t('pcbClipboard.reannotate')}
          </Button>
          <Button
            size="sm"
            variant={props.pasteAnnotation === 'keep' ? 'default' : 'ghost'}
            aria-pressed={props.pasteAnnotation === 'keep'}
            onClick={() => props.onPasteAnnotationChange('keep')}
          >
            {t('pcbClipboard.keepAnnotation')}
          </Button>
        </div>
        <p className="text-muted-foreground">{t('pcbClipboard.hint')}</p>
      </div>
      {selectionIds.length >= 2 && (
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['Align left', () => alignSelection(schematic, selectionIds, 'left')],
              ['Align centre', () => alignSelection(schematic, selectionIds, 'centreX')],
              ['Align right', () => alignSelection(schematic, selectionIds, 'right')],
              ['Align top', () => alignSelection(schematic, selectionIds, 'top')],
              ['Align middle', () => alignSelection(schematic, selectionIds, 'centreY')],
              ['Align bottom', () => alignSelection(schematic, selectionIds, 'bottom')],
              ['Distribute ↔', () => distributeSelection(schematic, selectionIds, 'horizontal')],
              ['Distribute ↕', () => distributeSelection(schematic, selectionIds, 'vertical')],
            ] as const
          ).map(([label, run]) => (
            <Button key={label} size="sm" variant="outline" onClick={() => block(label, run())}>
              {label}
            </Button>
          ))}
        </div>
      )}
      {selectionIds.length >= 1 && (
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => block('Rotate selection', rotateSelection(schematic, selectionIds))}
          >
            Rotate block
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              block('Mirror selection X', mirrorSelection(schematic, selectionIds, 'x'))
            }
          >
            Mirror X
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              block('Mirror selection Y', mirrorSelection(schematic, selectionIds, 'y'))
            }
          >
            Mirror Y
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const result = copySelection(schematic, selectionIds);
              block('Duplicate selection', result.schematic, result.newUuids);
            }}
          >
            Duplicate
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => block('Delete selection', deleteSelection(schematic, selectionIds), [])}
          >
            Delete
          </Button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="font-medium">Inspector</p>
          {rows.map((row) => (
            <div key={row.key} className="flex items-center gap-2">
              <span className="w-28 shrink-0 text-muted-foreground">{row.label}</span>
              {row.kind === 'boolean' ? (
                <input
                  type="checkbox"
                  aria-label={row.label}
                  checked={row.value === 'true'}
                  disabled={!row.editable}
                  onChange={(event) => {
                    if (!primaryId) return;
                    const result = applyInspectorEdit(
                      schematic,
                      primaryId,
                      row.key,
                      String(event.target.checked),
                    );
                    setMessage(result.message);
                    if (result.applied) props.onCommit(`Edit ${row.label}`, result.schematic);
                  }}
                />
              ) : row.kind === 'select' ? (
                <select
                  aria-label={row.label}
                  className="h-7 min-w-0 flex-1 rounded-md border bg-background px-1"
                  value={row.value}
                  disabled={!row.editable}
                  onChange={(event) => {
                    if (!primaryId) return;
                    const result = applyInspectorEdit(
                      schematic,
                      primaryId,
                      row.key,
                      event.target.value,
                    );
                    setMessage(result.message);
                    if (result.applied) props.onCommit(`Edit ${row.label}`, result.schematic);
                  }}
                >
                  {(row.options ?? []).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  key={`${row.key}-${row.value}`}
                  aria-label={row.label}
                  className="h-7 min-w-0 flex-1"
                  defaultValue={row.value}
                  disabled={!row.editable}
                  onBlur={(event) => {
                    if (!primaryId || event.target.value === row.value) return;
                    const result = applyInspectorEdit(
                      schematic,
                      primaryId,
                      row.key,
                      event.target.value,
                    );
                    setMessage(result.message);
                    if (result.applied) props.onCommit(`Edit ${row.label}`, result.schematic);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <p className="font-medium">Replace field values</p>
        <div className="flex gap-1">
          <Input
            aria-label="Replace field"
            className="h-7 w-24"
            value={replaceField}
            onChange={(event) => setReplaceField(event.target.value)}
          />
          <Input
            aria-label="Find value"
            className="h-7 min-w-0 flex-1"
            placeholder="Find"
            value={replaceFind}
            onChange={(event) => setReplaceFind(event.target.value)}
          />
          <Input
            aria-label="Replace with"
            className="h-7 min-w-0 flex-1"
            placeholder="Replace"
            value={replaceWith}
            onChange={(event) => setReplaceWith(event.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!replaceFind}
            onClick={() => {
              try {
                const result = replaceFieldValues(schematic, {
                  field: replaceField,
                  find: replaceFind,
                  replace: replaceWith,
                });
                setMessage(`Replaced ${result.count} value(s)`);
                if (result.count > 0) props.onCommit(`Replace ${replaceField}`, result.schematic);
              } catch (error) {
                setMessage(error instanceof Error ? error.message : String(error));
              }
            }}
          >
            Replace
          </Button>
        </div>
      </div>
      {message && <p className="text-muted-foreground">{message}</p>}
    </div>
  );
}
