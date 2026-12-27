import { cn } from 'cn';
import { type RefObject, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ctxAttrs } from '@/lib/context-target';
import type { Schematic } from '@/lib/kicad/schematic';
import {
  applySymbolProperties,
  changeSymbol,
  chooserEntries,
  displayReference,
  type FieldMergeMode,
  normalizeSymbolChooserState,
  pinTable,
  recordRecentSymbol,
  type SymbolChooserState,
  swapGates,
  symbolLinkStatus,
  symbolProperties,
  toggleFavouriteSymbol,
  unitSuffix,
  updateSymbolsFromLibrary,
} from '@/lib/kicad/schematic-symbols';
import {
  BUILTIN_SYMBOLS,
  type SymbolDef,
  symbolBodyStyles,
  symbolGraphicsFor,
  symbolPinsFor,
  symbolUnitCount,
} from '@/lib/kicad/symbol-library';

export interface PlacingSymbol {
  def: SymbolDef;
  unit: number;
  bodyStyle: 1 | 2;
  reference?: string | undefined;
}

interface Props {
  schematic: Schematic;
  accountKey: string;
  selectedUuid: string | null;
  placing: PlacingSymbol | null;
  lastPlacedLibId: string | null;
  searchRef: RefObject<HTMLInputElement | null>;
  onPlacingChange: (placing: PlacingSymbol | null) => void;
  onCommit: (label: string, next: Schematic) => void;
  onEditInSymbolEditor: (def: SymbolDef, copy: boolean) => void;
}

function SymbolPreview({
  def,
  unit,
  bodyStyle,
}: {
  def: SymbolDef;
  unit: number;
  bodyStyle: 1 | 2;
}) {
  const graphics = symbolGraphicsFor(def, unit, bodyStyle);
  const pins = symbolPinsFor(def, unit, bodyStyle);
  const xs = [...pins.map((pin) => pin.x), -7.62, 7.62];
  const ys = [...pins.map((pin) => pin.y), -7.62, 7.62];
  const minX = Math.min(...xs) - 2.54;
  const maxX = Math.max(...xs) + 2.54;
  const minY = Math.min(...ys) - 2.54;
  const maxY = Math.max(...ys) + 2.54;
  return (
    <svg
      viewBox={`${minX} ${-maxY} ${maxX - minX} ${maxY - minY}`}
      className="h-24 w-full rounded-md border bg-background text-foreground"
      role="img"
      aria-label={`Preview of ${def.libId} unit ${unitSuffix(unit)}`}
    >
      {graphics.map((graphic, index) => {
        const key = `${graphic.type}-${index}`;
        if (graphic.type === 'rectangle')
          return (
            <rect
              key={key}
              x={Math.min(graphic.x1, graphic.x2)}
              y={-Math.max(graphic.y1, graphic.y2)}
              width={Math.abs(graphic.x2 - graphic.x1)}
              height={Math.abs(graphic.y2 - graphic.y1)}
              fill="none"
              stroke="currentColor"
              strokeWidth={0.25}
            />
          );
        if (graphic.type === 'circle')
          return (
            <circle
              key={key}
              cx={graphic.x}
              cy={-graphic.y}
              r={graphic.radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={0.25}
            />
          );
        if (graphic.type === 'line')
          return (
            <polyline
              key={key}
              points={graphic.points.map(([x, y]) => `${x},${-y}`).join(' ')}
              fill="none"
              stroke="currentColor"
              strokeWidth={0.25}
            />
          );
        if (graphic.type === 'arc') {
          const start = [
            graphic.x + graphic.radius * Math.cos((graphic.startAngle * Math.PI) / 180),
            graphic.y + graphic.radius * Math.sin((graphic.startAngle * Math.PI) / 180),
          ];
          const end = [
            graphic.x + graphic.radius * Math.cos((graphic.endAngle * Math.PI) / 180),
            graphic.y + graphic.radius * Math.sin((graphic.endAngle * Math.PI) / 180),
          ];
          return (
            <path
              key={key}
              d={`M ${start[0]} ${-(start[1] as number)} A ${graphic.radius} ${graphic.radius} 0 0 0 ${end[0]} ${-(end[1] as number)}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={0.25}
            />
          );
        }
        return (
          <text key={key} x={graphic.x} y={-graphic.y} fontSize={graphic.size} fill="currentColor">
            {graphic.text}
          </text>
        );
      })}
      {pins.map((pin) => (
        <g key={`${pin.number}-${pin.unit ?? 0}-${pin.bodyStyle ?? 1}`}>
          <circle cx={pin.x} cy={-pin.y} r={0.4} fill="currentColor" />
          <text x={pin.x + 0.6} y={-pin.y - 0.6} fontSize={1.6} fill="currentColor">
            {pin.number}
          </text>
        </g>
      ))}
    </svg>
  );
}

/**
 * Schematic symbols section (slice 27): library chooser with search,
 * favourites/recents, preview with unit/body-style pickers and footprint,
 * plus the selected symbol's pin table, properties dialog, unit/gate
 * swap, change-symbol, update-from-library and link status.
 */
export function SchematicSymbolsSection(props: Props) {
  const { schematic, selectedUuid, placing } = props;
  const [query, setQuery] = useState('');
  const [chooserState, setChooserState] = useState<SymbolChooserState>({
    recents: [],
    favourites: [],
  });
  const [previewLibId, setPreviewLibId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [mergeMode, setMergeMode] = useState<FieldMergeMode>('keep');
  const [changeLibId, setChangeLibId] = useState('Device:R');
  const [swapUnit, setSwapUnit] = useState(2);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  type Draft = Omit<NonNullable<ReturnType<typeof symbolProperties>>, 'fields'> & {
    fields: Array<{ name: string; value: string; visible: boolean; _id: string }>;
  };
  const [draft, setDraft] = useState<Draft | null>(null);

  const storageKey = `dockflow-kicad-symbol-chooser-${props.accountKey}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setChooserState(normalizeSymbolChooserState(JSON.parse(raw)));
    } catch {
      // Corrupt persisted chooser state falls back to empty.
    }
  }, [storageKey]);
  const persistChooser = (next: SymbolChooserState) => {
    setChooserState(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Storage full/blocked: chooser state still applies for the session.
    }
  };
  useEffect(() => {
    if (props.lastPlacedLibId)
      setChooserState((current) => {
        const next = recordRecentSymbol(current, props.lastPlacedLibId as string);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // See persistChooser.
        }
        return next;
      });
  }, [props.lastPlacedLibId, storageKey]);

  const entries = useMemo(
    () => chooserEntries(BUILTIN_SYMBOLS, query, chooserState),
    [query, chooserState],
  );
  const previewDef =
    placing?.def ??
    BUILTIN_SYMBOLS.find((def) => def.libId === previewLibId) ??
    entries[0]?.def ??
    null;
  const previewUnit = placing && placing.def === previewDef ? placing.unit : 1;
  const previewBody = placing && placing.def === previewDef ? placing.bodyStyle : 1;
  const selected = schematic.symbols.find((symbol) => symbol.uuid === selectedUuid) ?? null;
  const selectedDef = selected
    ? (schematic.embeddedSymbols.find((def) => def.libId === selected.libId) ??
      BUILTIN_SYMBOLS.find((def) => def.libId === selected.libId))
    : undefined;
  const rows = useMemo(
    () => (selectedUuid ? pinTable(schematic, selectedUuid) : []),
    [schematic, selectedUuid],
  );
  const link = selected
    ? symbolLinkStatus(schematic).find((entry) => entry.uuid === selected.uuid)
    : undefined;

  const arm = (def: SymbolDef, unit = 1, bodyStyle: 1 | 2 = 1) => {
    setPreviewLibId(def.libId);
    props.onPlacingChange({ def, unit, bodyStyle });
  };

  const entryRow = (libId: string) => {
    const entry = entries.find((candidate) => candidate.def.libId === libId);
    if (!entry) return null;
    const { def } = entry;
    return (
      <div key={def.libId} className="flex items-center gap-1">
        <button
          type="button"
          {...ctxAttrs('kicad-symbol', { label: def.libId, libId: def.libId })}
          onClick={() => arm(def)}
          onMouseEnter={() => setPreviewLibId(def.libId)}
          className={cn(
            'flex min-w-0 flex-1 flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-accent',
            placing?.def.libId === def.libId && 'bg-accent',
          )}
        >
          <span className="text-sm font-medium">
            {def.libId}
            {entry.unitCount > 1 ? ` · ${entry.unitCount} units` : ''}
          </span>
          <span className="text-xs text-muted-foreground">{def.description}</span>
        </button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`${entry.favourite ? 'Remove' : 'Add'} ${def.libId} ${entry.favourite ? 'from' : 'to'} favourites`}
          onClick={() => persistChooser(toggleFavouriteSymbol(chooserState, def.libId))}
        >
          {entry.favourite ? '★' : '☆'}
        </Button>
      </div>
    );
  };

  const openProperties = () => {
    if (!selectedUuid) return;
    const properties = symbolProperties(schematic, selectedUuid);
    setDraft(
      properties
        ? {
            ...properties,
            fields: properties.fields.map((field, index) => ({
              ...field,
              _id: `${field.name}-${index}`,
            })),
          }
        : null,
    );
    setPropertiesOpen(true);
  };

  return (
    <div className="flex flex-col gap-2 text-xs">
      <Input
        ref={props.searchRef}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search symbols… (A)"
        aria-label="Search symbols"
      />
      <div className="max-h-64 shrink-0 overflow-y-auto">
        {!query && chooserState.favourites.length > 0 && (
          <>
            <p className="px-2 py-1 font-semibold text-muted-foreground">Favourites</p>
            {chooserState.favourites.map(entryRow)}
          </>
        )}
        {!query && chooserState.recents.length > 0 && (
          <>
            <p className="px-2 py-1 font-semibold text-muted-foreground">Recently used</p>
            {chooserState.recents.map(entryRow)}
          </>
        )}
        {!query && <p className="px-2 py-1 font-semibold text-muted-foreground">Library</p>}
        {entries.map((entry) => entryRow(entry.def.libId))}
        {entries.length === 0 && (
          <p className="px-2 py-1 text-muted-foreground">No symbols match.</p>
        )}
      </div>
      {previewDef && (
        <div className="flex flex-col gap-1">
          <SymbolPreview def={previewDef} unit={previewUnit} bodyStyle={previewBody} />
          <p>
            <span className="font-medium">{previewDef.libId}</span> — {previewDef.description}
          </p>
          <p className="text-muted-foreground">
            Reference {previewDef.referencePrefix} · Value {previewDef.name} · Footprint{' '}
            {previewDef.footprint || '—'}
            {previewDef.datasheet ? ` · Datasheet ${previewDef.datasheet}` : ''}
          </p>
          {symbolUnitCount(previewDef) > 1 && (
            <fieldset className="flex flex-wrap items-center gap-1">
              <legend className="float-left mr-1 text-muted-foreground">Unit</legend>
              {Array.from({ length: symbolUnitCount(previewDef) }, (_, index) => index + 1).map(
                (unit) => (
                  <Button
                    key={unit}
                    size="sm"
                    variant={previewUnit === unit ? 'default' : 'outline'}
                    onClick={() => arm(previewDef, unit, previewBody)}
                  >
                    {unitSuffix(unit)}
                  </Button>
                ),
              )}
            </fieldset>
          )}
          {symbolBodyStyles(previewDef).length > 1 && (
            <fieldset className="flex items-center gap-1">
              <legend className="float-left mr-1 text-muted-foreground">Body</legend>
              <Button
                size="sm"
                variant={previewBody === 1 ? 'default' : 'outline'}
                onClick={() => arm(previewDef, previewUnit, 1)}
              >
                Normal
              </Button>
              <Button
                size="sm"
                variant={previewBody === 2 ? 'default' : 'outline'}
                onClick={() => arm(previewDef, previewUnit, 2)}
              >
                De Morgan
              </Button>
            </fieldset>
          )}
          <p className="text-muted-foreground">
            {placing?.def.libId === previewDef.libId
              ? `Click the sheet to place ${previewDef.libId}${symbolUnitCount(previewDef) > 1 ? ` unit ${unitSuffix(previewUnit)}` : ''}${placing.reference ? ` of ${placing.reference}` : ''}.`
              : 'Select a symbol, then click the sheet to place it.'}
          </p>
        </div>
      )}

      {selected && (
        <div className="flex flex-col gap-2 border-t pt-2">
          <p className="font-medium">
            {displayReference(schematic, selected)} · {selected.libId}
            {link ? ` · library ${link.status}` : ''}
          </p>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={openProperties}>
              Properties…
            </Button>
            {selectedDef && symbolBodyStyles(selectedDef).length > 1 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  props.onCommit(
                    'Toggle body style',
                    (() => {
                      const properties = symbolProperties(schematic, selected.uuid);
                      if (!properties) return schematic;
                      return applySymbolProperties(schematic, selected.uuid, {
                        ...properties,
                        bodyStyle: properties.bodyStyle === 1 ? 2 : 1,
                      }).schematic;
                    })(),
                  )
                }
              >
                Body: {(selected.bodyStyle ?? 1) === 1 ? 'Normal' : 'De Morgan'}
              </Button>
            )}
            {selectedDef && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => props.onEditInSymbolEditor(selectedDef, false)}
                >
                  Edit symbol
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => props.onEditInSymbolEditor(selectedDef, true)}
                >
                  Edit copy
                </Button>
              </>
            )}
          </div>
          {selectedDef && symbolUnitCount(selectedDef) > 1 && (
            <div className="flex items-center gap-1">
              <label htmlFor="kicad-swap-unit">Swap gate with unit</label>
              <select
                id="kicad-swap-unit"
                className="rounded-md border bg-background px-1 py-0.5"
                value={swapUnit}
                onChange={(event) => setSwapUnit(Number(event.target.value))}
              >
                {Array.from({ length: symbolUnitCount(selectedDef) }, (_, index) => index + 1)
                  .filter((unit) => unit !== (selected.unit ?? 1))
                  .map((unit) => (
                    <option key={unit} value={unit}>
                      {unitSuffix(unit)}
                    </option>
                  ))}
              </select>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const result = swapGates(
                    schematic,
                    selected.reference,
                    selected.unit ?? 1,
                    swapUnit,
                  );
                  setMessage(result.message);
                  if (result.swapped) props.onCommit('Swap gates', result.schematic);
                }}
              >
                Swap
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1">
            <label htmlFor="kicad-change-symbol">Change symbol</label>
            <select
              id="kicad-change-symbol"
              className="min-w-0 flex-1 rounded-md border bg-background px-1 py-0.5"
              value={changeLibId}
              onChange={(event) => setChangeLibId(event.target.value)}
            >
              {BUILTIN_SYMBOLS.map((def) => (
                <option key={def.libId} value={def.libId}>
                  {def.libId}
                </option>
              ))}
            </select>
            <select
              aria-label="Field merge mode"
              className="rounded-md border bg-background px-1 py-0.5"
              value={mergeMode}
              onChange={(event) => setMergeMode(event.target.value as FieldMergeMode)}
            >
              <option value="keep">Keep fields</option>
              <option value="library">Library fields</option>
              <option value="reset">Reset fields</option>
            </select>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const def = BUILTIN_SYMBOLS.find((entry) => entry.libId === changeLibId);
                if (!def) return;
                const result = changeSymbol(schematic, selected.uuid, def, mergeMode);
                setMessage(result.message);
                if (result.changed) props.onCommit('Change symbol', result.schematic);
              }}
            >
              Change
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const result = updateSymbolsFromLibrary(schematic, BUILTIN_SYMBOLS, {
                  uuid: selected.uuid,
                  mode: mergeMode,
                });
                setMessage(
                  `Updated ${result.updated.join(', ') || 'none'}; unchanged ${result.unchanged.join(', ') || 'none'}; missing ${result.missing.join(', ') || 'none'}.`,
                );
                props.onCommit('Update symbol from library', result.schematic);
              }}
            >
              Update from library
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const result = updateSymbolsFromLibrary(schematic, BUILTIN_SYMBOLS, {
                  mode: mergeMode,
                });
                setMessage(
                  `Updated ${result.updated.length}, unchanged ${result.unchanged.length}, missing ${result.missing.join(', ') || 'none'}.`,
                );
                props.onCommit('Update all symbols from library', result.schematic);
              }}
            >
              Update all
            </Button>
          </div>
          {rows.length > 0 && (
            <table className="w-full text-left" aria-label="Pin table">
              <thead>
                <tr className="text-muted-foreground">
                  <th>Pin</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.number}>
                    <td>{row.number}</td>
                    <td>
                      {row.name}
                      {row.alternates.length ? ` (${row.alternates.join('/')})` : ''}
                    </td>
                    <td>
                      {row.electricalType}
                      {row.graphicStyle !== 'line' ? `/${row.graphicStyle}` : ''}
                      {row.hidden ? ' hidden' : ''}
                    </td>
                    <td>{row.noConnect ? 'No-connect' : (row.net ?? '—')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {message && (
            <p role="status" className="text-muted-foreground">
              {message}
            </p>
          )}
        </div>
      )}

      <Dialog open={propertiesOpen} onOpenChange={setPropertiesOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Symbol properties{draft ? ` — ${draft.libId}` : ''}</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="flex flex-col gap-2 text-xs">
              {(
                [
                  ['reference', 'Reference'],
                  ['value', 'Value'],
                  ['footprint', 'Footprint'],
                  ['datasheet', 'Datasheet'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2" htmlFor={`kicad-prop-${key}`}>
                  <span className="w-24 shrink-0">{label}</span>
                  <Input
                    id={`kicad-prop-${key}`}
                    value={draft[key]}
                    aria-label={label}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                  />
                </label>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1" htmlFor="kicad-prop-x">
                  X
                  <Input
                    id="kicad-prop-x"
                    type="number"
                    step="1.27"
                    className="w-24"
                    value={draft.x}
                    aria-label="Position X"
                    onChange={(event) => setDraft({ ...draft, x: Number(event.target.value) })}
                  />
                </label>
                <label className="flex items-center gap-1" htmlFor="kicad-prop-y">
                  Y
                  <Input
                    id="kicad-prop-y"
                    type="number"
                    step="1.27"
                    className="w-24"
                    value={draft.y}
                    aria-label="Position Y"
                    onChange={(event) => setDraft({ ...draft, y: Number(event.target.value) })}
                  />
                </label>
                <label className="flex items-center gap-1" htmlFor="kicad-prop-angle">
                  Angle
                  <select
                    id="kicad-prop-angle"
                    className="rounded-md border bg-background px-1 py-1"
                    value={draft.angle}
                    aria-label="Orientation"
                    onChange={(event) => setDraft({ ...draft, angle: Number(event.target.value) })}
                  >
                    {[0, 90, 180, 270].map((angle) => (
                      <option key={angle} value={angle}>
                        {angle}°
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1" htmlFor="kicad-prop-mirror">
                  Mirror
                  <select
                    id="kicad-prop-mirror"
                    className="rounded-md border bg-background px-1 py-1"
                    value={draft.mirror ?? ''}
                    aria-label="Mirror"
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        mirror: (event.target.value || null) as 'x' | 'y' | null,
                      })
                    }
                  >
                    <option value="">None</option>
                    <option value="x">X</option>
                    <option value="y">Y</option>
                  </select>
                </label>
                {draft.unitCount > 1 && (
                  <label className="flex items-center gap-1">
                    Unit
                    <select
                      className="rounded-md border bg-background px-1 py-1"
                      value={draft.unit}
                      aria-label="Unit"
                      onChange={(event) => setDraft({ ...draft, unit: Number(event.target.value) })}
                    >
                      {Array.from({ length: draft.unitCount }, (_, index) => index + 1).map(
                        (unit) => (
                          <option key={unit} value={unit}>
                            {unitSuffix(unit)}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                )}
                {draft.bodyStyles.length > 1 && (
                  <label className="flex items-center gap-1">
                    Body
                    <select
                      className="rounded-md border bg-background px-1 py-1"
                      value={draft.bodyStyle}
                      aria-label="Body style"
                      onChange={(event) =>
                        setDraft({ ...draft, bodyStyle: Number(event.target.value) as 1 | 2 })
                      }
                    >
                      <option value={1}>Normal</option>
                      <option value={2}>De Morgan</option>
                    </select>
                  </label>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    ['dnp', 'Do not populate'],
                    ['inBom', 'In BOM'],
                    ['onBoard', 'On board'],
                    ['excludeFromSim', 'Exclude from simulation'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={draft[key]}
                      onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <p className="font-medium">Custom fields</p>
              {draft.fields.map((field, index) => (
                <div key={field._id} className="flex items-center gap-1">
                  <Input
                    value={field.name}
                    aria-label={`Field ${index + 1} name`}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        fields: draft.fields.map((entry, i) =>
                          i === index ? { ...entry, name: event.target.value } : entry,
                        ),
                      })
                    }
                  />
                  <Input
                    value={field.value}
                    aria-label={`Field ${field.name} value`}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        fields: draft.fields.map((entry, i) =>
                          i === index ? { ...entry, value: event.target.value } : entry,
                        ),
                      })
                    }
                  />
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={field.visible}
                      aria-label={`Show ${field.name} on sheet`}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          fields: draft.fields.map((entry, i) =>
                            i === index ? { ...entry, visible: event.target.checked } : entry,
                          ),
                        })
                      }
                    />
                    Show
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={index === 0}
                    aria-label={`Move ${field.name} up`}
                    onClick={() => {
                      const fields = [...draft.fields];
                      const [moved] = fields.splice(index, 1);
                      if (moved) fields.splice(index - 1, 0, moved);
                      setDraft({ ...draft, fields });
                    }}
                  >
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={index === draft.fields.length - 1}
                    aria-label={`Move ${field.name} down`}
                    onClick={() => {
                      const fields = [...draft.fields];
                      const [moved] = fields.splice(index, 1);
                      if (moved) fields.splice(index + 1, 0, moved);
                      setDraft({ ...draft, fields });
                    }}
                  >
                    ↓
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${field.name}`}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        fields: draft.fields.filter((_, i) => i !== index),
                      })
                    }
                  >
                    ✕
                  </Button>
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setDraft({
                    ...draft,
                    fields: [
                      ...draft.fields,
                      {
                        name: `Field${draft.fields.length + 1}`,
                        value: '',
                        visible: false,
                        _id: `new-${Date.now()}`,
                      },
                    ],
                  })
                }
              >
                Add field
              </Button>
              {message && (
                <p role="status" className="text-muted-foreground">
                  {message}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPropertiesOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!draft || !selectedUuid) return;
                const result = applySymbolProperties(schematic, selectedUuid, draft);
                setMessage(result.message);
                if (result.applied) {
                  props.onCommit('Symbol properties', result.schematic);
                  setPropertiesOpen(false);
                }
              }}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
