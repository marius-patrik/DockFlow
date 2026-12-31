import { PanelSidebar } from '@dockflow/lib/components/PanelSidebar';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { useEffect, useMemo, useState } from 'react';
import {
  KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM,
  KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM,
  KICAD_SYMBOL_PIN_STROKE_WIDTH_MM,
} from '../../functions/canvas-stroke-widths';
import {
  DEFAULT_PCB_PREFERENCES,
  type PcbPreferences,
  pcbGridPositions,
} from '../../functions/customisation';
import { downloadBoardFiles } from '../../functions/download-board-files';
import {
  applyPinTable,
  builtinEditableSymbols,
  checkSymbol,
  createSymbol,
  deriveSymbol,
  type EditableSymbol,
  editableFromDef,
  exportSymbolLibrary,
  libraryTree,
  pinTableTsv,
  resolveSymbol,
  searchLibrary,
  symbolBounds,
  symbolFromPinList,
  wizardSymbol,
} from '../../functions/symbol-editor';

/**
 * Symbol sub-editor (slice 12, parity §3): library tree with search,
 * schematic-scale SVG preview (graphics, pins with graphic styles, visible
 * fields), properties, pin-table TSV bulk edit, DIP/QFP/BGA wizards,
 * datasheet pin-list import, derived symbols, KLC-style checker readout,
 * and `.kicad_sym` export. The same pure engine backs the server
 * `kicad.symbol.*` procedures (auto-MCP).
 */
export function SymbolEditor({
  seed,
  preferences = DEFAULT_PCB_PREFERENCES,
}: {
  preferences?: PcbPreferences;
  seed?: {
    def: import('../../functions/symbol-library').SymbolDef;
    copy: boolean;
    nonce: number;
  } | null;
}) {
  const [library, setLibrary] = useState<EditableSymbol[]>(() => builtinEditableSymbols());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [pinText, setPinText] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [newName, setNewName] = useState('NEW_SYMBOL');
  // Edit-in-symbol-editor from the schematic: seed with the library
  // symbol, or a copy under the User library when asked for a copy.
  useEffect(() => {
    if (!seed) return;
    const editable = editableFromDef(seed.def);
    const seeded = seed.copy
      ? {
          ...editable,
          libId: `User:${seed.def.name}_copy`,
          name: `${seed.def.name}_copy`,
        }
      : editable;
    setLibrary((current) =>
      current.some((symbol) => symbol.libId === seeded.libId)
        ? current.map((symbol) => (symbol.libId === seeded.libId ? seeded : symbol))
        : [...current, seeded],
    );
    setSelectedId(seeded.libId);
    setPinText(null);
  }, [seed]);

  const selected = library.find((symbol) => symbol.libId === selectedId) ?? library[0] ?? null;
  const resolved = useMemo(
    () => (selected ? resolveSymbol(selected, library) : null),
    [selected, library],
  );
  const issues = useMemo(
    () => (selected ? checkSymbol(selected, library) : []),
    [selected, library],
  );
  const tree = useMemo(() => libraryTree(searchLibrary(library, query)), [library, query]);

  const replace = (next: EditableSymbol) => {
    setLibrary((current) =>
      current.some((symbol) => symbol.libId === next.libId)
        ? current.map((symbol) => (symbol.libId === next.libId ? next : symbol))
        : [...current, next],
    );
    setSelectedId(next.libId);
    setPinText(null);
  };
  const patch = (changes: Partial<EditableSymbol>) => {
    if (selected) replace({ ...selected, ...changes });
  };

  const bounds = resolved ? symbolBounds(resolved) : { minX: -10, minY: -10, maxX: 10, maxY: 10 };
  const pad = 5.08;
  const viewBox = `${bounds.minX - pad} ${-(bounds.maxY + pad)} ${bounds.maxX - bounds.minX + pad * 2} ${bounds.maxY - bounds.minY + pad * 2}`;

  return (
    <div className="flex min-h-0 flex-1">
      <PanelSidebar
        id="kicad-symbol"
        side="left"
        defaultWidth={224}
        className="flex flex-col gap-2 border-e p-2"
      >
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search libraries…"
          aria-label="Search symbol libraries"
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {tree.map((group) => (
            <div key={group.library}>
              <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                {group.library}
              </div>
              {group.symbols.map((entry) => (
                <Button
                  variant="secondary"
                  size="default"
                  key={entry.libId}
                  type="button"
                  aria-pressed={selected?.libId === entry.libId}
                  data-highlight-active={selected?.libId === entry.libId || undefined}
                  onClick={() => {
                    setSelectedId(entry.libId);
                    setPinText(null);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
                >
                  <span>
                    {entry.name}
                    {entry.derived ? ' (derived)' : ''}
                  </span>
                  <span className="text-xs text-muted-foreground">{entry.pinCount} pins</span>
                </Button>
              ))}
            </div>
          ))}
        </div>
        <Input
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          aria-label="New symbol name"
        />
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => replace(createSymbol({ name: newName || 'NEW', pinCount: 8 }))}
          >
            New
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replace(wizardSymbol({ kind: 'dip', name: newName || 'DIP8', pinCount: 8 }))
            }
          >
            DIP-8
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replace(wizardSymbol({ kind: 'qfp', name: newName || 'QFP32', pinCount: 32 }))
            }
          >
            QFP-32
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replace(wizardSymbol({ kind: 'bga', name: newName || 'BGA64', rows: 8, cols: 8 }))
            }
          >
            BGA-64
          </Button>
          {selected ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => replace(deriveSymbol(selected, `${selected.name}_ALT`))}
            >
              Derive
            </Button>
          ) : null}
        </div>
      </PanelSidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-hidden bg-background">
          {resolved ? (
            <svg
              viewBox={viewBox}
              className="h-full w-full"
              role="img"
              aria-label={`Symbol ${resolved.name} preview`}
            >
              {/* gridMm.symbol pitch + showGrid/gridStyle preferences */}
              {pcbGridPositions(preferences, 'symbol', bounds.minX - pad, bounds.maxX + pad).map(
                (x) =>
                  preferences.gridStyle === 'lines' ? (
                    <line
                      key={`gx${x}`}
                      x1={x}
                      x2={x}
                      y1={-(bounds.maxY + pad)}
                      y2={-(bounds.minY - pad)}
                      stroke="currentColor"
                      strokeOpacity={0.15}
                      strokeWidth={KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM}
                    />
                  ) : (
                    pcbGridPositions(
                      preferences,
                      'symbol',
                      bounds.minY - pad,
                      bounds.maxY + pad,
                    ).map((y) => (
                      <circle
                        key={`g${x},${y}`}
                        cx={x}
                        cy={-y}
                        r={0.06}
                        fill="currentColor"
                        fillOpacity={0.25}
                      />
                    ))
                  ),
              )}
              {preferences.gridStyle === 'lines' &&
                pcbGridPositions(preferences, 'symbol', bounds.minY - pad, bounds.maxY + pad).map(
                  (y) => (
                    <line
                      key={`gy${y}`}
                      x1={bounds.minX - pad}
                      x2={bounds.maxX + pad}
                      y1={-y}
                      y2={-y}
                      stroke="currentColor"
                      strokeOpacity={0.15}
                      strokeWidth={KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM}
                    />
                  ),
                )}
              {resolved.graphics.map((graphic, index) => {
                const key = `g${index}`;
                const stroke = 'currentColor';
                if (graphic.type === 'rectangle' && graphic.points[1]) {
                  const [a, b] = graphic.points as [[number, number], [number, number]];
                  return (
                    <rect
                      key={key}
                      x={Math.min(a[0], b[0])}
                      y={-Math.max(a[1], b[1])}
                      width={Math.abs(b[0] - a[0])}
                      height={Math.abs(b[1] - a[1])}
                      fill={graphic.fill === 'none' ? 'none' : 'var(--accent)'}
                      stroke={stroke}
                      strokeWidth={KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM}
                    />
                  );
                }
                if (graphic.type === 'circle' && graphic.points[0]) {
                  return (
                    <circle
                      key={key}
                      cx={graphic.points[0][0]}
                      cy={-graphic.points[0][1]}
                      r={graphic.radius ?? 1}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM}
                    />
                  );
                }
                if (graphic.type === 'text' && graphic.points[0]) {
                  return (
                    <text
                      key={key}
                      x={graphic.points[0][0]}
                      y={-graphic.points[0][1]}
                      fontSize={graphic.size ?? 1.27}
                      fill="currentColor"
                      textAnchor="middle"
                    >
                      {graphic.text}
                    </text>
                  );
                }
                return (
                  <polyline
                    key={key}
                    points={graphic.points.map(([x, y]) => `${x},${-y}`).join(' ')}
                    fill={graphic.type === 'polygon' ? 'var(--accent)' : 'none'}
                    stroke={stroke}
                    strokeWidth={KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM}
                  />
                );
              })}
              {resolved.pins.map((pin) => {
                const radians = (pin.angle * Math.PI) / 180;
                const bodyX = pin.x - Math.cos(radians) * pin.length;
                const bodyY = pin.y - Math.sin(radians) * pin.length;
                return (
                  <g key={`${pin.unit}-${pin.number}`}>
                    <line
                      x1={pin.x}
                      y1={-pin.y}
                      x2={bodyX}
                      y2={-bodyY}
                      stroke="currentColor"
                      strokeWidth={KICAD_SYMBOL_PIN_STROKE_WIDTH_MM}
                    />
                    {pin.graphicStyle === 'inverted' || pin.graphicStyle === 'inverted_clock' ? (
                      <circle
                        cx={bodyX}
                        cy={-bodyY}
                        r={0.4}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={KICAD_SYMBOL_PIN_STROKE_WIDTH_MM}
                      />
                    ) : null}
                    {pin.graphicStyle.includes('clock') ? (
                      <polyline
                        points={`${bodyX},${-bodyY - 0.6} ${bodyX + Math.cos(radians) * 0.8},${-bodyY} ${bodyX},${-bodyY + 0.6}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={KICAD_SYMBOL_PIN_STROKE_WIDTH_MM}
                      />
                    ) : null}
                    {pin.numberVisible ? (
                      <text
                        x={pin.x}
                        y={-pin.y - 0.4}
                        fontSize={pin.numberSize}
                        fill="currentColor"
                        textAnchor="middle"
                      >
                        {pin.number}
                      </text>
                    ) : null}
                    {pin.nameVisible ? (
                      <text
                        x={bodyX}
                        y={-bodyY + 0.4}
                        fontSize={pin.nameSize}
                        fill="currentColor"
                        textAnchor="middle"
                      >
                        {pin.name}
                      </text>
                    ) : null}
                  </g>
                );
              })}
              {resolved.fields
                .filter((field) => field.visible)
                .map((field) => (
                  <text
                    key={field.name}
                    x={field.x}
                    y={-field.y}
                    fontSize={field.size}
                    fontWeight={field.bold ? 'bold' : undefined}
                    fontStyle={field.italic ? 'italic' : undefined}
                    fill="currentColor"
                    textAnchor="middle"
                  >
                    {field.value}
                  </text>
                ))}
            </svg>
          ) : null}
        </div>
        {selected ? (
          <div className="grid max-h-[45%] shrink-0 grid-cols-2 gap-3 overflow-y-auto border-t p-3">
            <div className="flex flex-col gap-2">
              <div className="text-sm font-semibold">
                {selected.libId}
                {selected.extends ? ` extends ${selected.extends}` : ''} ·{' '}
                {resolved?.pins.length ?? 0} pins · {selected.unitCount} unit(s)
              </div>
              <Input
                value={selected.description}
                onChange={(e) => patch({ description: e.target.value })}
                placeholder="Description"
                aria-label="Description"
              />
              <Input
                value={selected.keywords}
                onChange={(e) => patch({ keywords: e.target.value })}
                placeholder="Keywords"
                aria-label="Keywords"
              />
              <Input
                value={selected.datasheet}
                onChange={(e) => patch({ datasheet: e.target.value })}
                placeholder="Datasheet URL"
                aria-label="Datasheet"
              />
              <Input
                value={selected.footprint}
                onChange={(e) => patch({ footprint: e.target.value })}
                placeholder="Footprint"
                aria-label="Footprint"
              />
              <Input
                value={selected.footprintFilters.join(' ')}
                onChange={(e) =>
                  patch({ footprintFilters: e.target.value.split(/\s+/).filter(Boolean) })
                }
                placeholder="Footprint filters (space separated)"
                aria-label="Footprint filters"
              />
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadBoardFiles([
                      {
                        filename: `${selected.name}.kicad_sym`,
                        content: exportSymbolLibrary([selected]),
                      },
                    ])
                  }
                >
                  Export .kicad_sym
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadBoardFiles([
                      { filename: 'library.kicad_sym', content: exportSymbolLibrary(library) },
                    ])
                  }
                >
                  Export library
                </Button>
              </div>
              <div className="text-xs">
                {issues.length === 0 ? (
                  <span className="text-muted-foreground">Checker: no issues</span>
                ) : (
                  issues.map((issue) => (
                    <div
                      key={`${issue.severity}-${issue.message}`}
                      className={
                        issue.severity === 'error' ? 'text-destructive' : 'text-muted-foreground'
                      }
                    >
                      {issue.severity}: {issue.message}
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold" htmlFor="kicad-pin-table">
                Pin table (TSV: number, name, type, style, unit, x, y, angle, length)
              </label>
              <Textarea
                id="kicad-pin-table"
                className="min-h-28 rounded-md border bg-background p-2 font-mono text-xs"
                value={pinText ?? pinTableTsv(selected)}
                onChange={(event) => setPinText(event.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => pinText !== null && replace(applyPinTable(selected, pinText))}
              >
                Apply pin table
              </Button>
              <label className="text-xs font-semibold" htmlFor="kicad-pin-import">
                Import datasheet pin list
              </label>
              <Textarea
                id="kicad-pin-import"
                className="min-h-16 rounded-md border bg-background p-2 font-mono text-xs"
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                placeholder={'1 VCC power_in\n2 GND power_in'}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  importText.trim() && replace(symbolFromPinList(newName || 'IMPORTED', importText))
                }
              >
                Create from pin list
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
