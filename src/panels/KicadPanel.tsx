import { useMutation } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  Cable,
  CircuitBoard,
  Download,
  Eraser,
  FilePlus2,
  MousePointer2,
  RotateCw,
  Tag,
  Trash2,
  Upload,
  Waypoints,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Board3dView } from '@/components/kicad/Board3dView';
import { BoardEditor } from '@/components/kicad/BoardEditor';
import { CalculatorsPanel } from '@/components/kicad/CalculatorsPanel';
import { FootprintEditor } from '@/components/kicad/FootprintEditor';
import { LibrariesPanel } from '@/components/kicad/LibrariesPanel';
import { OutputsPanel } from '@/components/kicad/OutputsPanel';
import { ScriptingPanel } from '@/components/kicad/ScriptingPanel';
import { SimulationPanel } from '@/components/kicad/SimulationPanel';
import { SymbolEditor } from '@/components/kicad/SymbolEditor';
import { TransferPanel } from '@/components/kicad/TransferPanel';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelEmpty, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import {
  type Board,
  emptyBoard,
  serializeBoard,
  updateBoardFromSchematic,
} from '@/lib/kicad/board';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { bomFile } from '@/lib/kicad/manufacturing';
import {
  BUILTIN_TEMPLATES,
  instantiateTemplate,
  templateBoard,
  templateById,
} from '@/lib/kicad/project-templates';
import {
  compileNets,
  emptySchematic,
  newUuid,
  nextReference,
  parseSchematic,
  placedPins,
  type Schematic,
  serializeSchematic,
  symbolDefFor,
} from '@/lib/kicad/schematic';
import {
  annotateSchematic,
  ercReport,
  exportNetlist,
  runErcFull,
} from '@/lib/kicad/schematic-checks';
import { BUILTIN_SYMBOLS, type SymbolDef, searchSymbols } from '@/lib/kicad/symbol-library';
import { useOmnibarContribution } from '@/lib/omnibar';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

type Tool = 'select' | 'wire' | 'label' | 'delete';
const subEditorLabel = (mode: string) =>
  mode === 'pcb' ? 'PCB' : mode === '3d' ? '3D' : mode[0]?.toUpperCase() + mode.slice(1);
const GRID = 1.27;
const snap = (value: number) => Math.round(value / GRID) * GRID;

/**
 * KiCad panel slice 1 (docs/plans/kicad-editor.md §9.1-2): schematic
 * editor over the native .kicad_sch model — symbol library sidebar,
 * placement, orthogonal wiring, labels, ERC/netlist status, import and
 * export of real KiCad files. Tools live in the global toolbar.
 */
export function KicadPanel() {
  const { data: session, isPending } = useSession();
  const [schematic, setSchematic] = useState<Schematic>(() => emptySchematic());
  const [board, setBoard] = useState<Board>(() => emptyBoard());
  const [subEditor, setSubEditor] = useState<
    | 'schematic'
    | 'pcb'
    | 'symbol'
    | 'footprint'
    | '3d'
    | 'calculators'
    | 'simulation'
    | 'outputs'
    | 'transfer'
    | 'libraries'
    | 'scripting'
  >('schematic');
  const [tool, setTool] = useState<Tool>('select');
  const [placing, setPlacing] = useState<SymbolDef | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [wireStart, setWireStart] = useState<[number, number] | null>(null);
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const [query, setQuery] = useState('');
  const [inlineEdit, setInlineEdit] = useState<
    | { kind: 'label'; x: number; y: number; text: string }
    | { kind: 'value'; uuid: string; text: string }
    | null
  >(null);
  const [view, setView] = useState({ x: 40, y: 40, scale: 4 });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ uuid: string; dx: number; dy: number } | null>(null);
  const panRef = useRef<{ x: number; y: number; viewX: number; viewY: number } | null>(null);

  const symbols = useMemo(() => searchSymbols(query), [query]);
  const nets = useMemo(() => compileNets(schematic), [schematic]);
  const erc = useMemo(() => runErcFull(schematic), [schematic]);
  const selectedSymbol = schematic.symbols.find((symbol) => symbol.uuid === selected);

  const toSheet = useCallback(
    (event: { clientX: number; clientY: number; currentTarget: EventTarget }): [number, number] => {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      return [
        snap((event.clientX - rect.left - view.x) / view.scale),
        snap((event.clientY - rect.top - view.y) / view.scale),
      ];
    },
    [view],
  );

  const placeSymbol = useCallback((def: SymbolDef, x: number, y: number) => {
    setSchematic((current) => ({
      ...current,
      symbols: [
        ...current.symbols,
        {
          uuid: newUuid(),
          libId: def.libId,
          reference: def.referencePrefix.startsWith('#')
            ? `${def.referencePrefix}PWR${current.symbols.length + 1}`
            : nextReference(current, def.referencePrefix),
          value: def.name,
          footprint: def.footprint,
          x,
          y,
          angle: 0,
        },
      ],
    }));
  }, []);

  const deleteSelected = useCallback(() => {
    if (!selected) return;
    setSchematic((current) => ({
      ...current,
      symbols: current.symbols.filter((symbol) => symbol.uuid !== selected),
      wires: current.wires.filter((wire) => wire.uuid !== selected),
      labels: current.labels.filter((label) => label.uuid !== selected),
    }));
    setSelected(null);
  }, [selected]);

  const rotateSelected = useCallback(() => {
    if (!selected) return;
    setSchematic((current) => ({
      ...current,
      symbols: current.symbols.map((symbol) =>
        symbol.uuid === selected ? { ...symbol, angle: (symbol.angle + 90) % 360 } : symbol,
      ),
    }));
  }, [selected]);

  const exportFile = useCallback(() => {
    downloadBoardFiles([
      { filename: 'schematic.kicad_sch', content: serializeSchematic(schematic) },
    ]);
  }, [schematic]);

  const importFile = useCallback(async (file: File) => {
    setSchematic(parseSchematic(await file.text()));
    setSelected(null);
  }, []);

  const trpc = useTRPC();
  const archiveProject = useMutation(trpc.kicad.project.archive.mutationOptions());
  const downloadArchive = useCallback(async () => {
    const files = instantiateTemplate(templateById('blank'), 'dockflow').map((file) =>
      file.path.endsWith('.kicad_sch')
        ? { ...file, text: serializeSchematic(schematic) }
        : file.path.endsWith('.kicad_pcb')
          ? { ...file, text: serializeBoard(board) }
          : file,
    );
    const result = await archiveProject.mutateAsync({ name: 'dockflow', files });
    const bytes = Uint8Array.from(atob(result.base64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = result.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [archiveProject, board, schematic]);

  useToolbarContributions(
    'kicad',
    subEditor === 'pcb'
      ? { actions: [], menus: {}, status: [] }
      : {
          actions: [
            {
              id: 'kicad.tool-select',
              label: 'Select',
              icon: MousePointer2,
              checked: tool === 'select',
              onSelect: () => setTool('select'),
            },
            {
              id: 'kicad.tool-wire',
              label: 'Wire',
              icon: Cable,
              checked: tool === 'wire',
              onSelect: () => setTool('wire'),
            },
            {
              id: 'kicad.tool-label',
              label: 'Label',
              icon: Tag,
              checked: tool === 'label',
              onSelect: () => setTool('label'),
            },
            {
              id: 'kicad.rotate',
              label: 'Rotate',
              icon: RotateCw,
              disabled: !selectedSymbol,
              onSelect: rotateSelected,
            },
            {
              id: 'kicad.delete',
              label: 'Delete',
              icon: Trash2,
              disabled: !selected,
              onSelect: deleteSelected,
            },
          ],
          menus: {
            file: [
              {
                id: 'kicad.new',
                label: 'New schematic',
                icon: FilePlus2,
                onSelect: () => setSchematic(emptySchematic()),
              },
              {
                id: 'kicad.new-from-template',
                label: 'New from template',
                icon: FilePlus2,
                submenu: BUILTIN_TEMPLATES.map((template) => ({
                  id: `kicad.template.${template.id}`,
                  label: `${template.category}: ${template.name}`,
                  onSelect: () => {
                    setSchematic(emptySchematic());
                    setBoard(templateBoard(template));
                    setSelected(null);
                  },
                })),
              },
              {
                id: 'kicad.archive',
                label: 'Archive project (.zip)',
                icon: Download,
                onSelect: () => void downloadArchive(),
              },
              {
                id: 'kicad.import',
                label: 'Import .kicad_sch…',
                icon: Upload,
                onSelect: () => fileRef.current?.click(),
              },
              {
                id: 'kicad.export',
                label: 'Export .kicad_sch',
                icon: Download,
                onSelect: exportFile,
              },
              {
                id: 'kicad.annotate',
                label: 'Annotate schematic',
                icon: Tag,
                onSelect: () => setSchematic((current) => annotateSchematic(current).schematic),
              },
              {
                id: 'kicad.annotate-reset',
                label: 'Re-annotate (reset, fill gaps)',
                icon: Tag,
                onSelect: () =>
                  setSchematic(
                    (current) =>
                      annotateSchematic(current, { existing: 'reset', fillGaps: true }).schematic,
                  ),
              },
              {
                id: 'kicad.output-netlist',
                label: 'Export netlist (KiCad)',
                icon: Download,
                onSelect: () => {
                  const url = URL.createObjectURL(
                    new Blob([exportNetlist(schematic, 'kicad')], { type: 'text/plain' }),
                  );
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = 'netlist.net';
                  anchor.click();
                  URL.revokeObjectURL(url);
                },
              },
              {
                id: 'kicad.output-erc-report',
                label: 'Export ERC report',
                icon: Download,
                onSelect: () => {
                  const url = URL.createObjectURL(
                    new Blob([ercReport(erc, 'text')], { type: 'text/plain' }),
                  );
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = 'erc-report.txt';
                  anchor.click();
                  URL.revokeObjectURL(url);
                },
              },
              {
                id: 'kicad.output-bom',
                label: 'Export BOM (CSV)',
                icon: Download,
                onSelect: () => {
                  const file = bomFile(schematic);
                  const url = URL.createObjectURL(new Blob([file.content], { type: 'text/csv' }));
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = file.filename;
                  anchor.click();
                  URL.revokeObjectURL(url);
                },
              },
            ],
            panel: {
              label: 'PCB',
              items: [
                {
                  id: 'kicad.clear',
                  label: 'Clear sheet',
                  icon: Eraser,
                  onSelect: () => setSchematic(emptySchematic()),
                },
                {
                  id: 'kicad.place',
                  label: 'Place symbol',
                  icon: CircuitBoard,
                  submenu: BUILTIN_SYMBOLS.map((def) => ({
                    id: `kicad.place.${def.libId}`,
                    label: `${def.libId} — ${def.description}`,
                    onSelect: () => setPlacing(def),
                  })),
                },
              ],
            },
          },
          status: [
            { id: 'kicad.nets', label: `${nets.length} nets`, icon: Waypoints },
            { id: 'kicad.erc', label: erc.length === 0 ? 'ERC clean' : `ERC ${erc.length}` },
            { id: 'kicad.cursor', label: `${cursor[0].toFixed(2)}, ${cursor[1].toFixed(2)} mm` },
          ],
        },
  );

  useOmnibarContribution(
    'kicad',
    subEditor === 'pcb'
      ? { placeholder: 'PCB', modeLabel: 'PCB', suggestions: () => [] }
      : {
          placeholder: 'Search symbols…',
          modeLabel: 'PCB',
          icon: CircuitBoard,
          emptySuggestionsLabel: 'No symbols match',
          suggestions: (value) =>
            searchSymbols(value)
              .slice(0, 12)
              .map((def) => ({
                id: `kicad-symbol:${def.libId}`,
                label: def.libId,
                description: def.description,
                icon: CircuitBoard,
                group: 'Symbols',
                onSelect: () => setPlacing(def),
              })),
          onSubmit: (value) => {
            const match = searchSymbols(value)[0];
            if (match) setPlacing(match);
          },
        },
  );

  // Canvas rendering: grid, wires, junctions, labels, symbols + pins.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = parent.clientWidth * ratio;
    canvas.height = parent.clientHeight * ratio;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    const styles = getComputedStyle(document.documentElement);
    const foreground = styles.getPropertyValue('--foreground').trim() || '#e5e5e5';
    const muted = styles.getPropertyValue('--muted-foreground').trim() || '#888';
    const accent = styles.getPropertyValue('--primary').trim() || '#4da3ff';
    const toScreenX = (x: number) => view.x + x * view.scale;
    const toScreenY = (y: number) => view.y + y * view.scale;
    ctx.clearRect(0, 0, parent.clientWidth, parent.clientHeight);
    ctx.fillStyle = muted;
    ctx.globalAlpha = 0.35;
    for (let gx = 0; gx < 300; gx += GRID * 2) {
      for (let gy = 0; gy < 220; gy += GRID * 2) {
        ctx.fillRect(toScreenX(gx), toScreenY(gy), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    for (const wire of schematic.wires) {
      ctx.beginPath();
      wire.points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(toScreenX(x), toScreenY(y));
        else ctx.lineTo(toScreenX(x), toScreenY(y));
      });
      ctx.stroke();
    }
    if (wireStart) {
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(toScreenX(wireStart[0]), toScreenY(wireStart[1]));
      ctx.lineTo(toScreenX(cursor[0]), toScreenY(wireStart[1]));
      ctx.lineTo(toScreenX(cursor[0]), toScreenY(cursor[1]));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = accent;
    for (const junction of schematic.junctions) {
      ctx.beginPath();
      ctx.arc(toScreenX(junction.x), toScreenY(junction.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = '12px sans-serif';
    for (const label of schematic.labels) {
      ctx.fillStyle = accent;
      ctx.fillText(label.text, toScreenX(label.x) + 3, toScreenY(label.y) - 3);
    }
    for (const placed of schematic.symbols) {
      const def = symbolDefFor(schematic, placed.libId);
      const isSelected = placed.uuid === selected;
      ctx.save();
      ctx.translate(toScreenX(placed.x), toScreenY(placed.y));
      ctx.rotate((placed.angle * Math.PI) / 180);
      if (placed.mirror === 'y') ctx.scale(-1, 1);
      if (placed.mirror === 'x') ctx.scale(1, -1);
      ctx.strokeStyle = isSelected ? accent : foreground;
      ctx.lineWidth = isSelected ? 2 : 1.4;
      const sx = (x: number) => x * view.scale;
      const sy = (y: number) => -y * view.scale;
      for (const graphic of def?.graphics ?? []) {
        ctx.beginPath();
        if (graphic.type === 'rectangle') {
          ctx.rect(
            sx(graphic.x1),
            sy(graphic.y1),
            sx(graphic.x2 - graphic.x1),
            sy(graphic.y2 - graphic.y1),
          );
        } else if (graphic.type === 'line') {
          graphic.points.forEach(([x, y], index) => {
            if (index === 0) ctx.moveTo(sx(x), sy(y));
            else ctx.lineTo(sx(x), sy(y));
          });
        } else if (graphic.type === 'circle') {
          ctx.arc(sx(graphic.x), sy(graphic.y), graphic.radius * view.scale, 0, Math.PI * 2);
        } else if (graphic.type === 'arc') {
          ctx.arc(
            sx(graphic.x),
            sy(graphic.y),
            graphic.radius * view.scale,
            (-graphic.endAngle * Math.PI) / 180,
            (-graphic.startAngle * Math.PI) / 180,
          );
        } else if (graphic.type === 'text') {
          ctx.fillStyle = foreground;
          ctx.fillText(graphic.text, sx(graphic.x), sy(graphic.y));
        }
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = foreground;
      ctx.fillText(placed.reference, toScreenX(placed.x) + 10, toScreenY(placed.y) - 8);
      ctx.fillStyle = muted;
      ctx.fillText(placed.value, toScreenX(placed.x) + 10, toScreenY(placed.y) + 14);
      ctx.fillStyle = accent;
      for (const pin of placedPins(schematic, placed)) {
        ctx.beginPath();
        ctx.arc(toScreenX(pin.x), toScreenY(pin.y), 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (placing) {
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = accent;
      ctx.strokeRect(toScreenX(cursor[0]) - 10, toScreenY(cursor[1]) - 10, 20, 20);
      ctx.globalAlpha = 1;
    }
  }, [schematic, view, selected, wireStart, cursor, placing]);

  if (isPending) return <PanelEmpty icon={<CircuitBoard />} title="PCB" description="Loading…" />;
  if (!session) return <SignInRequired />;

  const hitSymbol = (x: number, y: number) =>
    [...schematic.symbols]
      .reverse()
      .find((symbol) => Math.abs(symbol.x - x) <= 7.62 && Math.abs(symbol.y - y) <= 7.62);

  const updatePcb = () => {
    setBoard((current) => updateBoardFromSchematic(current, schematic).board);
    setSubEditor('pcb');
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-1 border-b p-1" role="tablist" aria-label="PCB sub-editors">
        {(
          [
            'schematic',
            'pcb',
            'symbol',
            'footprint',
            '3d',
            'calculators',
            'simulation',
            'outputs',
            'transfer',
            'libraries',
            'scripting',
          ] as const
        ).map((mode) => (
          <Button
            key={mode}
            size="sm"
            role="tab"
            aria-selected={subEditor === mode}
            variant={subEditor === mode ? 'default' : 'ghost'}
            onClick={() => setSubEditor(mode)}
          >
            {subEditorLabel(mode)}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={updatePcb}>
          Update PCB from schematic
        </Button>
      </div>
      {subEditor === 'calculators' ? (
        <CalculatorsPanel
          accountKey={session?.user?.id ?? 'anonymous'}
          onInsertText={(text) => {
            setSchematic((current) => ({
              ...current,
              labels: [
                ...current.labels,
                { uuid: newUuid(), text, x: 25.4, y: 25.4, kind: 'label' as const },
              ],
            }));
            setBoard((current) => ({
              ...current,
              graphics: [
                ...current.graphics,
                {
                  uuid: newUuid(),
                  kind: 'text' as const,
                  layer: 'F.SilkS',
                  start: [10, 10] as [number, number],
                  end: [10, 10] as [number, number],
                  width: 0.15,
                  text,
                },
              ],
            }));
            setSubEditor('schematic');
          }}
        />
      ) : subEditor === 'outputs' ? (
        <OutputsPanel board={board} schematic={schematic} />
      ) : subEditor === 'transfer' ? (
        <TransferPanel
          board={board}
          schematic={schematic}
          onBoard={setBoard}
          onSchematic={setSchematic}
        />
      ) : subEditor === 'scripting' ? (
        <ScriptingPanel
          board={board}
          schematic={schematic}
          onBoard={setBoard}
          accountKey={session?.user?.id ?? 'anonymous'}
        />
      ) : subEditor === 'libraries' ? (
        <LibrariesPanel accountKey={session?.user?.id ?? 'anonymous'} />
      ) : subEditor === 'simulation' ? (
        <SimulationPanel schematic={schematic} accountKey={session?.user?.id ?? 'anonymous'} />
      ) : subEditor === 'symbol' ? (
        <SymbolEditor />
      ) : subEditor === 'footprint' ? (
        <FootprintEditor />
      ) : subEditor === '3d' ? (
        <div className="min-h-0 flex-1">
          <Board3dView board={board} />
        </div>
      ) : subEditor === 'pcb' ? (
        <div className="min-h-0 flex-1">
          <BoardEditor board={board} onChange={setBoard} onUpdateFromSchematic={updatePcb} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <PanelSidebar
            id="kicad"
            side="left"
            defaultWidth={224}
            className="flex flex-col gap-2 border-r p-2"
          >
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search symbols…"
              aria-label="Search symbols"
            />
            <div className="min-h-0 flex-1 overflow-y-auto">
              {symbols.map((def) => (
                <button
                  key={def.libId}
                  type="button"
                  onClick={() => setPlacing(def)}
                  className={cn(
                    'flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-accent',
                    placing?.libId === def.libId && 'bg-accent',
                  )}
                >
                  <span className="text-sm font-medium">{def.libId}</span>
                  <span className="text-xs text-muted-foreground">{def.description}</span>
                </button>
              ))}
            </div>
            <div className="border-t pt-2 text-xs text-muted-foreground">
              <p>
                {schematic.symbols.length} symbols · {nets.length} nets
              </p>
              {erc.slice(0, 4).map((marker) => (
                <p
                  key={`${marker.rule}-${marker.message}`}
                  className={marker.severity === 'error' ? 'text-destructive' : undefined}
                >
                  {marker.message}
                </p>
              ))}
              {selectedSymbol && (
                <p className="mt-1">
                  {selectedSymbol.reference} = {selectedSymbol.value}
                  {selectedSymbol.footprint ? ` · ${selectedSymbol.footprint}` : ''}
                </p>
              )}
            </div>
          </PanelSidebar>
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <canvas
              ref={canvasRef}
              className="h-full w-full touch-none"
              onWheel={(event) => {
                setView((current) => ({
                  ...current,
                  scale: Math.min(20, Math.max(1, current.scale * (event.deltaY < 0 ? 1.1 : 0.9))),
                }));
              }}
              onPointerMove={(event) => {
                const point = toSheet(event);
                setCursor(point);
                if (panRef.current) {
                  setView((current) => ({
                    ...current,
                    x: panRef.current!.viewX + event.clientX - panRef.current!.x,
                    y: panRef.current!.viewY + event.clientY - panRef.current!.y,
                  }));
                }
                if (dragRef.current) {
                  const { uuid, dx, dy } = dragRef.current;
                  setSchematic((current) => ({
                    ...current,
                    symbols: current.symbols.map((symbol) =>
                      symbol.uuid === uuid
                        ? { ...symbol, x: point[0] - dx, y: point[1] - dy }
                        : symbol,
                    ),
                  }));
                }
              }}
              onPointerDown={(event) => {
                const point = toSheet(event);
                if (event.button === 1 || event.altKey) {
                  panRef.current = {
                    x: event.clientX,
                    y: event.clientY,
                    viewX: view.x,
                    viewY: view.y,
                  };
                  return;
                }
                if (placing) {
                  placeSymbol(placing, point[0], point[1]);
                  if (!event.shiftKey) setPlacing(null);
                  return;
                }
                if (tool === 'wire') {
                  if (!wireStart) setWireStart(point);
                  else {
                    const points: Array<[number, number]> =
                      wireStart[0] === point[0] || wireStart[1] === point[1]
                        ? [wireStart, point]
                        : [wireStart, [point[0], wireStart[1]], point];
                    setSchematic((current) => ({
                      ...current,
                      wires: [...current.wires, { uuid: newUuid(), points }],
                    }));
                    setWireStart(event.shiftKey ? point : null);
                  }
                  return;
                }
                if (tool === 'label') {
                  setInlineEdit({ kind: 'label', x: point[0], y: point[1], text: '' });
                  return;
                }
                const hit = hitSymbol(point[0], point[1]);
                if (tool === 'delete') {
                  if (hit) {
                    setSelected(hit.uuid);
                    setSchematic((current) => ({
                      ...current,
                      symbols: current.symbols.filter((symbol) => symbol.uuid !== hit.uuid),
                    }));
                    setSelected(null);
                  }
                  return;
                }
                setSelected(hit?.uuid ?? null);
                if (hit)
                  dragRef.current = { uuid: hit.uuid, dx: point[0] - hit.x, dy: point[1] - hit.y };
              }}
              onPointerUp={() => {
                dragRef.current = null;
                panRef.current = null;
              }}
              onDoubleClick={(event) => {
                const point = toSheet(event);
                const hit = hitSymbol(point[0], point[1]);
                if (!hit) return;
                setInlineEdit({ kind: 'value', uuid: hit.uuid, text: hit.value });
              }}
            />
            {schematic.symbols.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <PanelEmpty
                  icon={<CircuitBoard />}
                  title="Schematic"
                  description="Pick a symbol from the library, click to place it, then wire pins together. Import a .kicad_sch from the File menu."
                />
              </div>
            )}
            {inlineEdit && (
              <form
                className="absolute top-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-md border bg-popover p-1 shadow"
                onSubmit={(event) => {
                  event.preventDefault();
                  const text = inlineEdit.text.trim();
                  if (text && inlineEdit.kind === 'label') {
                    setSchematic((current) => ({
                      ...current,
                      labels: [
                        ...current.labels,
                        {
                          uuid: newUuid(),
                          text,
                          x: inlineEdit.x,
                          y: inlineEdit.y,
                          kind: 'label',
                        },
                      ],
                    }));
                  }
                  if (inlineEdit.kind === 'value') {
                    setSchematic((current) => ({
                      ...current,
                      symbols: current.symbols.map((symbol) =>
                        symbol.uuid === inlineEdit.uuid ? { ...symbol, value: text } : symbol,
                      ),
                    }));
                  }
                  setInlineEdit(null);
                }}
              >
                <Input
                  autoFocus
                  value={inlineEdit.text}
                  onChange={(event) => setInlineEdit({ ...inlineEdit, text: event.target.value })}
                  placeholder={inlineEdit.kind === 'label' ? 'Net label' : 'Value'}
                  aria-label={inlineEdit.kind === 'label' ? 'Net label' : 'Value'}
                  className="h-8 w-44"
                />
                <Button size="sm" type="submit">
                  OK
                </Button>
                <Button size="sm" variant="ghost" type="button" onClick={() => setInlineEdit(null)}>
                  Cancel
                </Button>
              </form>
            )}
            <div className="absolute right-2 bottom-2 flex gap-1">
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                Import
              </Button>
              <Button size="sm" variant="outline" onClick={exportFile}>
                Export .kicad_sch
              </Button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".kicad_sch,.kicad_sym"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importFile(file);
                event.target.value = '';
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
