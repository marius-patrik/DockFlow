import { useEffect, useMemo, useState } from 'react';
import { PanelSidebar } from '@/components/PanelSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DEFAULT_PCB_PREFERENCES,
  type PcbPreferences,
  pcbGridPositions,
} from '@/lib/kicad/customisation';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import {
  applyPadTable,
  builtinEditableFootprints,
  checkFootprint,
  createFootprint,
  type EditableFootprint,
  exportFootprint,
  exportFootprintLibrary,
  footprintBounds,
  footprintLibraryTree,
  generateCourtyard,
  generateSilkscreen,
  padTableTsv,
  polarityMarker,
  searchFootprints,
  wizardFootprint,
} from '@/lib/kicad/footprint-editor';

const LAYER_COLOURS: Record<string, string> = {
  'F.Cu': '#c83434',
  'B.Cu': '#4d7dd1',
  'F.SilkS': '#e8e8e8',
  'B.SilkS': '#9aa5b1',
  'F.CrtYd': '#d17ab5',
  'B.CrtYd': '#a55a8a',
  'F.Fab': '#c8b458',
  'B.Fab': '#a08a3a',
  'F.Mask': '#7a2d8b',
  'F.Paste': '#8b8b8b',
};

/**
 * Footprint sub-editor (slice 13, parity §4): `.pretty` library tree with
 * search, mm-scale SVG preview (pads by layer, silk/fab/courtyard
 * graphics, reference/value text), properties + attributes, pad-table TSV
 * bulk edit, chip/SOIC/QFP/QFN/BGA/DIP/header wizards, courtyard +
 * silkscreen + polarity generators, checker readout, and `.kicad_mod` /
 * `.pretty` export. The same pure engine backs the server
 * `kicad.footprint.*` procedures (auto-MCP).
 */
export function FootprintEditor({
  seed,
  preferences = DEFAULT_PCB_PREFERENCES,
}: {
  seed?: { footprint: EditableFootprint; nonce: number } | null;
  preferences?: PcbPreferences;
}) {
  const [library, setLibrary] = useState<EditableFootprint[]>(() => builtinEditableFootprints());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [padText, setPadText] = useState<string | null>(null);
  const [newName, setNewName] = useState('NEW_FOOTPRINT');

  useEffect(() => {
    if (!seed) return;
    setLibrary((current) =>
      current.some((fp) => fp.libId === seed.footprint.libId)
        ? current.map((fp) => (fp.libId === seed.footprint.libId ? seed.footprint : fp))
        : [...current, seed.footprint],
    );
    setSelectedId(seed.footprint.libId);
    setPadText(null);
  }, [seed]);
  const selected = library.find((fp) => fp.libId === selectedId) ?? library[0] ?? null;
  const issues = useMemo(() => (selected ? checkFootprint(selected) : []), [selected]);
  const tree = useMemo(
    () => footprintLibraryTree(searchFootprints(library, query)),
    [library, query],
  );

  const replace = (next: EditableFootprint) => {
    setLibrary((current) =>
      current.some((fp) => fp.libId === next.libId)
        ? current.map((fp) => (fp.libId === next.libId ? next : fp))
        : [...current, next],
    );
    setSelectedId(next.libId);
    setPadText(null);
  };
  const patch = (changes: Partial<EditableFootprint>) => {
    if (selected) replace({ ...selected, ...changes });
  };

  const bounds = selected ? footprintBounds(selected) : { minX: -5, minY: -5, maxX: 5, maxY: 5 };
  const pad = 1.5;
  const viewBox = `${bounds.minX - pad} ${bounds.minY - pad} ${bounds.maxX - bounds.minX + pad * 2} ${bounds.maxY - bounds.minY + pad * 2}`;

  return (
    <div className="flex min-h-0 flex-1">
      <PanelSidebar
        id="kicad-footprint"
        side="left"
        defaultWidth={224}
        className="flex flex-col gap-2 border-r p-2"
      >
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search libraries…"
          aria-label="Search footprint libraries"
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {tree.map((group) => (
            <div key={group.library}>
              <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                {group.library}.pretty
              </div>
              {group.footprints.map((entry) => (
                <button
                  key={entry.libId}
                  type="button"
                  onClick={() => {
                    setSelectedId(entry.libId);
                    setPadText(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent ${selected?.libId === entry.libId ? 'bg-accent' : ''}`}
                >
                  <span className="min-w-0 truncate">{entry.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {entry.padCount} pads
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <Input
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          aria-label="New footprint name"
        />
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => replace(createFootprint({ name: newName || 'NEW' }))}
          >
            New
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => replace(wizardFootprint({ kind: 'chip', name: newName || 'CHIP' }))}
          >
            Chip
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replace(wizardFootprint({ kind: 'soic', name: newName || 'SOIC-8', pinCount: 8 }))
            }
          >
            SOIC-8
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replace(
                wizardFootprint({
                  kind: 'qfn',
                  name: newName || 'QFN-32',
                  pinCount: 32,
                  bodyWidth: 5,
                }),
              )
            }
          >
            QFN-32
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replace(wizardFootprint({ kind: 'bga', name: newName || 'BGA-64', rows: 8, cols: 8 }))
            }
          >
            BGA-64
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replace(wizardFootprint({ kind: 'dip', name: newName || 'DIP-8', pinCount: 8 }))
            }
          >
            DIP-8
          </Button>
        </div>
      </PanelSidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-hidden bg-background">
          {selected ? (
            <svg
              viewBox={viewBox}
              className="h-full w-full"
              role="img"
              aria-label={`Footprint ${selected.name} preview`}
            >
              {/* gridMm.footprint pitch + showGrid/gridStyle preferences */}
              {pcbGridPositions(preferences, 'footprint', bounds.minX - pad, bounds.maxX + pad).map(
                (x) =>
                  preferences.gridStyle === 'lines' ? (
                    <line key={`gx${x}`} x1={x} x2={x} y1={bounds.minY - pad} y2={bounds.maxY + pad} stroke="currentColor" strokeOpacity={0.15} strokeWidth={0.02} />
                  ) : (
                    pcbGridPositions(preferences, 'footprint', bounds.minY - pad, bounds.maxY + pad).map((y) => (
                      <circle key={`g${x},${y}`} cx={x} cy={y} r={0.04} fill="currentColor" fillOpacity={0.25} />
                    <line
                      key={`gx${x}`}
                      x1={x}
                      x2={x}
                      y1={bounds.minY - pad}
                      y2={bounds.maxY + pad}
                      stroke="currentColor"
                      strokeOpacity={0.15}
                      strokeWidth={0.02}
                    />
                    pcbGridPositions(
                      preferences,
                      'footprint',
                      bounds.minY - pad,
                      bounds.maxY + pad,
                    ).map((y) => (
                      <circle
                        key={`g${x},${y}`}
                        cx={x}
                        cy={y}
                        r={0.04}
                        fill="currentColor"
                        fillOpacity={0.25}
                      />
                    ))
                  ),
              )}
              {preferences.gridStyle === 'lines' &&
                pcbGridPositions(preferences, 'footprint', bounds.minY - pad, bounds.maxY + pad).map((y) => (
                  <line key={`gy${y}`} x1={bounds.minX - pad} x2={bounds.maxX + pad} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.15} strokeWidth={0.02} />
                pcbGridPositions(
                  preferences,
                  'footprint',
                  bounds.minY - pad,
                  bounds.maxY + pad,
                ).map((y) => (
                  <line
                    key={`gy${y}`}
                    x1={bounds.minX - pad}
                    x2={bounds.maxX + pad}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.15}
                    strokeWidth={0.02}
                  />
                ))}
              {selected.graphics.map((graphic) => {
                const key = `${graphic.kind}-${graphic.layer}-${graphic.start.join(',')}-${graphic.end.join(',')}-${graphic.text ?? ''}`;
                const stroke = LAYER_COLOURS[graphic.layer] ?? 'currentColor';
                if (graphic.kind === 'fp_text') {
                  return (
                    <text
                      key={key}
                      x={graphic.start[0]}
                      y={graphic.start[1]}
                      fontSize={0.8}
                      fill={stroke}
                      textAnchor="middle"
                    >
                      {graphic.text}
                    </text>
                  );
                }
                if (graphic.kind === 'fp_rect') {
                  return (
                    <rect
                      key={key}
                      x={Math.min(graphic.start[0], graphic.end[0])}
                      y={Math.min(graphic.start[1], graphic.end[1])}
                      width={Math.abs(graphic.end[0] - graphic.start[0])}
                      height={Math.abs(graphic.end[1] - graphic.start[1])}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={graphic.width}
                    />
                  );
                }
                if (graphic.kind === 'fp_circle') {
                  const radius = Math.hypot(
                    graphic.end[0] - graphic.start[0],
                    graphic.end[1] - graphic.start[1],
                  );
                  return (
                    <circle
                      key={key}
                      cx={graphic.start[0]}
                      cy={graphic.start[1]}
                      r={radius}
                      fill={graphic.fill === 'solid' ? stroke : 'none'}
                      stroke={stroke}
                      strokeWidth={graphic.width}
                    />
                  );
                }
                const points =
                  graphic.kind === 'fp_poly'
                    ? (graphic.points ?? [])
                    : [graphic.start, ...(graphic.mid ? [graphic.mid] : []), graphic.end];
                return (
                  <polyline
                    key={key}
                    points={points.map(([x, y]) => `${x},${y}`).join(' ')}
                    fill={graphic.fill === 'solid' ? stroke : 'none'}
                    stroke={stroke}
                    strokeWidth={graphic.width}
                  />
                );
              })}
              {selected.pads.map((entry) => {
                const fill =
                  entry.type === 'np_thru_hole'
                    ? 'none'
                    : (LAYER_COLOURS[entry.layers[0] ?? 'F.Cu'] ?? '#c83434');
                const drill = entry.drillOval ? Math.max(...entry.drillOval) : entry.drill;
                return (
                  <g
                    key={`${entry.number}-${entry.type}-${entry.x}-${entry.y}-${entry.layers.join('/')}`}
                  >
                    {entry.shape === 'circle' || entry.shape === 'oval' ? (
                      <ellipse
                        cx={entry.x}
                        cy={entry.y}
                        rx={entry.width / 2}
                        ry={entry.height / 2}
                        fill={fill}
                        transform={`rotate(${entry.angle} ${entry.x} ${entry.y})`}
                      />
                    ) : (
                      <rect
                        x={entry.x - entry.width / 2}
                        y={entry.y - entry.height / 2}
                        width={entry.width}
                        height={entry.height}
                        rx={
                          entry.shape === 'roundrect'
                            ? Math.min(entry.width, entry.height) * 0.25
                            : 0
                        }
                        fill={fill}
                        transform={`rotate(${entry.angle} ${entry.x} ${entry.y})`}
                      />
                    )}
                    {drill ? (
                      <circle cx={entry.x} cy={entry.y} r={drill / 2} fill="var(--background)" />
                    ) : null}
                    <text
                      x={entry.x}
                      y={entry.y}
                      fontSize={Math.min(0.6, entry.height * 0.7)}
                      fill="#fff"
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      {entry.number}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : null}
        </div>
        {selected ? (
          <div className="grid max-h-[45%] shrink-0 grid-cols-2 gap-3 overflow-y-auto border-t p-3">
            <div className="flex flex-col gap-2">
              <div className="text-sm font-semibold">
                {selected.libId} · {selected.pads.length} pads · {selected.type}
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
                value={selected.models[0]?.path ?? ''}
                onChange={(e) =>
                  patch({
                    models: e.target.value ? [{ ...selected.models[0], path: e.target.value }] : [],
                  })
                }
                placeholder="3D model path (.step/.wrl)"
                aria-label="3D model path"
              />
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {(
                  [
                    ['excludeFromBom', 'Exclude from BOM'],
                    ['excludeFromPosFiles', 'Exclude from position files'],
                    ['boardOnly', 'Board only'],
                    ['dnp', 'DNP'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={selected[key]}
                      onChange={(e) => patch({ [key]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => replace(generateCourtyard(selected))}
                >
                  Courtyard
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => replace(generateSilkscreen(selected))}
                >
                  Silkscreen + pin 1
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => replace(polarityMarker(selected))}
                >
                  Polarity +
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadBoardFiles([
                      {
                        filename: `${selected.name}.kicad_mod`,
                        content: exportFootprint(selected),
                      },
                    ])
                  }
                >
                  Export .kicad_mod
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadBoardFiles(
                      exportFootprintLibrary(library).map((file) => ({
                        filename: file.path,
                        content: file.text,
                      })),
                    )
                  }
                >
                  Export .pretty
                </Button>
              </div>
              <div className="text-xs">
                {issues.length === 0 ? (
                  <span className="text-muted-foreground">Checker: no issues</span>
                ) : (
                  issues.map((issue) => (
                    <div
                      key={`${issue.rule}-${issue.message}`}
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
              <label className="text-xs font-semibold" htmlFor="kicad-pad-table">
                Pad table (TSV: number, type, shape, x, y, angle, width, height, drill, layers)
              </label>
              <textarea
                id="kicad-pad-table"
                className="min-h-40 rounded-md border bg-background p-2 font-mono text-xs"
                value={padText ?? padTableTsv(selected)}
                onChange={(event) => setPadText(event.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => padText !== null && replace(applyPadTable(selected, padText))}
              >
                Apply pad table
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
