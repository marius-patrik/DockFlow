import { useMutation } from '@tanstack/react-query';
import {
  Cable,
  CircuitBoard,
  Download,
  FlipHorizontal2,
  MousePointer2,
  Octagon,
  RotateCw,
  Square,
  Trash2,
  Upload,
  Waypoints,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BoardNavigationSection } from '@/components/kicad/BoardNavigationSection';
import { BoardSetupSection } from '@/components/kicad/BoardSetupSection';
import { BoardSidebarLists } from '@/components/kicad/BoardSidebarLists';
import { GraphicsSection } from '@/components/kicad/GraphicsSection';
import { PlacementDepthSection } from '@/components/kicad/PlacementDepthSection';
import { PlacementSection } from '@/components/kicad/PlacementSection';
import { type DiffPairSize, RoutingSection } from '@/components/kicad/RoutingSection';
import { ZonesSection } from '@/components/kicad/ZonesSection';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelEmpty } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import {
  type Board,
  type FootprintInstance,
  instantiateFootprint,
  LAYER_COLOURS,
  netName,
  padLayer,
  padPosition,
  parseBoard,
  ratsnest,
  serializeBoard,
} from '@/lib/kicad/board';
import {
  magneticSnap,
  normalizeGrid,
  resolveLayerDisplay,
  themeColours,
} from '@/lib/kicad/board-appearance';
import {
  boardToScreen,
  cycleLayer,
  dragBoxMode,
  dragBoxRect,
  isClickTravel,
  normalizeLayerPair,
  screenToBoard,
  swapLayerPair,
  zoomAtPoint,
} from '@/lib/kicad/board-canvas';
import { drcReport, runDrcFull } from '@/lib/kicad/board-drc';
import { expandGraphicForPlot, originMarkers } from '@/lib/kicad/board-graphics';
import {
  type BoardItemKind,
  type BoardVisibility,
  boardCatalogueBounds,
  boardItems,
  boxSelect,
  cycleAtPoint,
  normalizeBoardVisibility,
  normalizeSelectionFilter,
  zoomFit,
} from '@/lib/kicad/board-navigation';
import {
  type BoardDesignSetup,
  boardLayersForSetup,
  copperLayerNames,
  defaultBoardDesignSetup,
  resolveNetClass,
  serializeStackup,
  stackupThicknessMm,
} from '@/lib/kicad/board-setup';
import {
  assignLayerColours,
  contextCommandIdsFor,
  cycleSelection,
  DEFAULT_PCB_PREFERENCES,
  formatMeasurement,
  markerAnnouncement,
  normalizePcbPreferences,
  PCB_COMMANDS,
  type PcbPreferences,
  selectionAnnouncement,
  snapValue,
  themeById,
} from '@/lib/kicad/customisation';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { fabricationBundle, plotDrill, positionFile, preflight } from '@/lib/kicad/manufacturing';
import { courtyardHalos, ratsnestView } from '@/lib/kicad/placement-depth';
import {
  type CornerMode,
  midRouteVia,
  netHighlightView,
  nextViaType,
  optimizeRoutePoints,
  placeVia,
  type RouterMode,
  routePath,
  routingCollisions,
  shoveTracks,
  snapRoutePoint,
  tracksFromPath,
  type ViaSize,
  type ViaType,
  walkAroundPath,
} from '@/lib/kicad/routing';
import { newUuid } from '@/lib/kicad/schematic';
import { hatchLines, isKeepoutZone, normalizeZoneSettings, zoneLayers } from '@/lib/kicad/zones';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

type Tool = 'select' | 'route' | 'via' | 'zone' | 'outline' | 'delete';
const DEFAULT_GRID = 0.25;

/**
 * PCB layout editor (slice 2): placement, 45° routing with vias, zones,
 * Edge.Cuts outline, layer appearance, ratsnest and DRC — over the native
 * .kicad_pcb model. Tools live in the global toolbar.
 */
export function BoardEditor({
  board,
  onChange,
  onUpdateFromSchematic,
  preferences: preferencesInput,
  probeFootprintUuid,
  onCrossProbeSchematic,
  onEditFootprint,
}: {
  board: Board;
  onChange: (board: Board) => void;
  onUpdateFromSchematic: () => void;
  preferences?: PcbPreferences;
  probeFootprintUuid?: string | null;
  onCrossProbeSchematic?: (reference: string) => void;
  onEditFootprint?: (footprint: FootprintInstance) => void;
}) {
  const preferences = useMemo(
    () => normalizePcbPreferences(preferencesInput ?? DEFAULT_PCB_PREFERENCES),
    [preferencesInput],
  );
  const boardTheme = useMemo(
    () => themeById(preferences.boardTheme).board,
    [preferences.boardTheme],
  );
  const layerNamesKey = board.layers.map((layer) => layer.name).join(',');
  const layerColours = useMemo(
    () =>
      assignLayerColours(
        [...new Set([...Object.keys(LAYER_COLOURS), ...layerNamesKey.split(',')])],
        themeById(preferences.boardTheme),
      ),
    [layerNamesKey, preferences.boardTheme],
  );
  const grid = preferences.gridMm.pcb ?? DEFAULT_GRID;
  const snap = (value: number) => snapValue(value, grid, preferences.snapToGrid);
  const [announcement, setAnnouncement] = useState('');
  const [tool, setTool] = useState<Tool>('select');
  const [activeLayer, setActiveLayer] = useState('F.Cu');
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedSet, setSelectedSet] = useState<string[]>([]);
  const [highlightNet, setHighlightNet] = useState<number | null>(null);
  const [routeStart, setRouteStart] = useState<[number, number] | null>(null);
  const [routeNet, setRouteNet] = useState('');
  const [cornerMode, setCornerMode] = useState<CornerMode>('45');
  const [routerMode, setRouterMode] = useState<RouterMode>('highlight');
  const [viaType, setViaType] = useState<ViaType>('through');
  const [routeWidth, setRouteWidth] = useState(0.25);
  const [viaSize, setViaSize] = useState<ViaSize>({ diameter: 0.6, drill: 0.3 });
  const [diffPairSize, setDiffPairSize] = useState<DiffPairSize>({ width: 0.2, gap: 0.2 });
  const [snapToPads, setSnapToPads] = useState(true);
  const [optimizeRoute, setOptimizeRoute] = useState(true);
  const [removeRedundant, setRemoveRedundant] = useState(true);
  const [netColours, setNetColours] = useState<Record<number, string>>({});
  const [isolatedNet, setIsolatedNet] = useState(false);
  const [zonePoints, setZonePoints] = useState<Array<[number, number]>>([]);
  const trpc = useTRPC();
  const refillZonesMutation = useMutation(trpc.kicad.zones.refill.mutationOptions());
  const [placing, setPlacing] = useState<string | null>(null);
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const [view, setView] = useState({ x: 30, y: 30, scale: 6 });
  const [flipped, setFlipped] = useState(false);
  const [visibility, setVisibility] = useState<BoardVisibility>(() =>
    normalizeBoardVisibility(null),
  );
  const [filterKinds, setFilterKinds] = useState<BoardItemKind[]>([]);
  const [layerPair, setLayerPair] = useState({ primary: 'F.Cu', secondary: 'B.Cu' });
  const [boxDrag, setBoxDrag] = useState<{
    start: [number, number];
    end: [number, number];
    additive: boolean;
  } | null>(null);
  const clickRef = useRef<{ px: [number, number]; point: [number, number] } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ uuid: string; dx: number; dy: number } | null>(null);
  const panRef = useRef<{ x: number; y: number; viewX: number; viewY: number } | null>(null);
  const imageCacheRef = useRef(new Map<string, HTMLImageElement>());
  const [imageTick, setImageTick] = useState(0);

  const [setup, setSetup] = useState<BoardDesignSetup>(() => defaultBoardDesignSetup());
  const [showHalos, setShowHalos] = useState(false);
  const copper = useMemo(() => copperLayerNames(setup.copperLayers), [setup.copperLayers]);
  const nest = useMemo(() => ratsnest(board), [board]);
  const flipAxisX = useMemo(() => {
    const bounds = boardCatalogueBounds(board);
    return bounds ? (bounds.minX + bounds.maxX) / 2 : 0;
  }, [board]);
  const drc = useMemo(() => runDrcFull(board, setup), [board, setup]);
  const selectedFootprint = board.footprints.find((fp) => fp.uuid === selected);
  useEffect(() => {
    if (!probeFootprintUuid) return;
    const target = board.footprints.find((fp) => fp.uuid === probeFootprintUuid);
    if (!target) return;
    setSelected(target.uuid);
    setSelectedSet([target.uuid]);
    setAnnouncement(`Cross-probe: ${target.reference} highlighted on board`);
    setView((current) => ({
      ...current,
      x: 400 - target.x * current.scale,
      y: 300 - target.y * current.scale,
    }));
  }, [probeFootprintUuid, board.footprints]);
  const visible = useCallback(
    (layer: string) => resolveLayerDisplay(setup, layer, { hidden, activeLayer }).visible,
    [hidden, setup, activeLayer],
  );
  const displayColours = useMemo(() => {
    const merged = { ...layerColours, ...themeColours(setup) };
    for (const layer of Object.keys(merged))
      merged[layer] = resolveLayerDisplay(setup, layer, { hidden, activeLayer }).colour;
    return merged;
  }, [layerColours, setup, hidden, activeLayer]);

  const patch = useCallback(
    (fn: (board: Board) => Board) => onChange(fn(board)),
    [board, onChange],
  );

  const applySetup = useCallback(
    (next: BoardDesignSetup) => {
      setSetup(next);
      const fallback = next.netClasses.find((entry) => entry.name === 'Default');
      patch((b) => ({
        ...b,
        layers: boardLayersForSetup(next),
        thickness: Math.round(stackupThicknessMm(next.stackup) * 1000) / 1000,
        setup: {
          clearance: fallback?.clearance ?? b.setup.clearance,
          trackWidth: fallback?.trackWidth ?? b.setup.trackWidth,
          viaSize: fallback?.viaDiameter ?? b.setup.viaSize,
          viaDrill: fallback?.viaDrill ?? b.setup.viaDrill,
        },
      }));
    },
    [patch],
  );

  const rotateSelected = useCallback(() => {
    if (!selected) return;
    patch((b) => ({
      ...b,
      footprints: b.footprints.map((fp) =>
        fp.uuid === selected && !fp.locked ? { ...fp, angle: (fp.angle + 90) % 360 } : fp,
      ),
    }));
  }, [patch, selected]);

  const flipSelected = useCallback(() => {
    if (!selected) return;
    patch((b) => ({
      ...b,
      footprints: b.footprints.map((fp) =>
        fp.uuid === selected && !fp.locked
          ? { ...fp, layer: fp.layer === 'F.Cu' ? 'B.Cu' : 'F.Cu' }
          : fp,
      ),
    }));
  }, [patch, selected]);

  const deleteSelected = useCallback(() => {
    if (!selected) return;
    patch((b) => ({
      ...b,
      footprints: b.footprints.filter((fp) => fp.uuid !== selected || fp.locked),
      tracks: b.tracks.filter((t) => t.uuid !== selected),
      vias: b.vias.filter((v) => v.uuid !== selected),
      zones: b.zones.filter((z) => z.uuid !== selected),
      graphics: b.graphics.filter((g) => g.uuid !== selected),
    }));
    setSelected(null);
  }, [patch, selected]);

  const exportFile = useCallback(
    () => downloadBoardFiles([{ filename: 'board.kicad_pcb', content: serializeBoard(board) }]),
    [board],
  );
  const downloadFiles = downloadBoardFiles;
  const runBoardCommand = useCallback(
    (id: string) => {
      switch (id) {
        case 'kicad.pcb.select':
          setTool('select');
          break;
        case 'kicad.pcb.route':
          setTool('route');
          break;
        case 'kicad.pcb.via':
          setTool('via');
          break;
        case 'kicad.pcb.zone':
          setTool('zone');
          break;
        case 'kicad.pcb.outline':
          setTool('outline');
          break;
        case 'kicad.pcb.rotate':
          rotateSelected();
          break;
        case 'kicad.pcb.flip':
          flipSelected();
          break;
        case 'kicad.pcb.delete':
          deleteSelected();
          break;
        case 'kicad.pcb.fillZones':
          void refillZonesMutation
            .mutateAsync({ board: board as never })
            .then((result) => {
              patch((b) => ({ ...b, zones: result.board.zones as Board['zones'] }));
              setAnnouncement(`${result.reports.length} zone layer(s) refilled`);
            })
            .catch((error: unknown) =>
              setAnnouncement(error instanceof Error ? error.message : 'Zone refill failed'),
            );
          break;
        case 'kicad.pcb.import':
          fileRef.current?.click();
          break;
        case 'kicad.pcb.export':
          exportFile();
          break;
        case 'kicad.pcb.drc':
          downloadFiles([{ filename: 'drc-report.html', content: drcReport(drc, 'html') }]);
          break;
        case 'kicad.pcb.fabrication':
          downloadFiles(fabricationBundle(board));
          break;
        default:
          break;
      }
    },
    [
      board,
      deleteSelected,
      drc,
      exportFile,
      flipSelected,
      patch,
      refillZonesMutation,
      rotateSelected,
    ],
  );
  useEffect(() => {
    const listener = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string | undefined }>).detail?.id;
      if (id?.startsWith('kicad.pcb.')) runBoardCommand(id);
    };
    window.addEventListener('dockflow:kicad-command', listener);
    return () => window.removeEventListener('dockflow:kicad-command', listener);
  }, [runBoardCommand]);
  useContextActions(
    [
      'kicad-footprint',
      'kicad-pad',
      'kicad-track',
      'kicad-via',
      'kicad-zone',
      'kicad-board-canvas',
    ],
    (target) => {
      if (useAppStore.getState().activePanelId !== 'kicad') return null;
      const uuid = target.payload.uuid;
      if (uuid && uuid !== selected) setSelected(uuid);
      return contextCommandIdsFor(target.type).map((id) => ({
        id: `kicad.ctx.${id}`,
        label: PCB_COMMANDS.find((command) => command.id === id)?.label ?? id,
        onSelect: () => runBoardCommand(id),
      }));
    },
  );
  useEffect(() => {
    if (!preferences.announceSelection) return;
    const fp = board.footprints.find((entry) => entry.uuid === selected);
    setAnnouncement(
      selectionAnnouncement(
        fp ? { label: `${fp.reference} ${fp.value}`, x: fp.x, y: fp.y } : null,
        navigator.language,
        preferences.unit,
        preferences.decimals,
      ),
    );
  }, [
    board.footprints,
    preferences.announceSelection,
    preferences.decimals,
    preferences.unit,
    selected,
  ]);
  useEffect(() => {
    if (!preferences.announceMarkers || drc.length === 0) return;
    setAnnouncement(markerAnnouncement(drc, 'DRC', navigator.language));
  }, [drc, preferences.announceMarkers]);

  useToolbarContributions('kicad', {
    actions: [
      {
        id: 'kicad.board-select',
        label: 'Select',
        icon: MousePointer2,
        checked: tool === 'select',
        onSelect: () => setTool('select'),
      },
      {
        id: 'kicad.board-route',
        label: 'Route track',
        icon: Cable,
        checked: tool === 'route',
        onSelect: () => setTool('route'),
      },
      {
        id: 'kicad.board-via',
        label: 'Place via',
        icon: Octagon,
        checked: tool === 'via',
        onSelect: () => setTool('via'),
      },
      {
        id: 'kicad.board-zone',
        label: 'Copper zone',
        icon: Square,
        checked: tool === 'zone',
        onSelect: () => setTool('zone'),
      },
      {
        id: 'kicad.board-rotate',
        label: 'Rotate',
        icon: RotateCw,
        disabled: !selectedFootprint,
        onSelect: rotateSelected,
      },
      {
        id: 'kicad.board-flip',
        label: 'Flip side',
        icon: FlipHorizontal2,
        disabled: !selectedFootprint,
        onSelect: flipSelected,
      },
      {
        id: 'kicad.board-delete',
        label: 'Delete',
        icon: Trash2,
        disabled: !selected,
        onSelect: deleteSelected,
      },
      {
        id: 'kicad.board-flip-view',
        label: flipped ? 'Unflip board view (M)' : 'Flip board view (M)',
        icon: FlipHorizontal2,
        checked: flipped,
        onSelect: () => setFlipped((cur) => !cur),
      },
    ],
    menus: {
      file: [
        {
          id: 'kicad.board-update',
          label: 'Update PCB from schematic (F8)',
          icon: Waypoints,
          onSelect: onUpdateFromSchematic,
        },
        {
          id: 'kicad.board-import',
          label: 'Import .kicad_pcb…',
          icon: Upload,
          onSelect: () => fileRef.current?.click(),
        },
        {
          id: 'kicad.board-export',
          label: 'Export .kicad_pcb',
          icon: Download,
          onSelect: exportFile,
        },
        {
          id: 'kicad.output-fabrication',
          label: 'Fabrication outputs (Gerber + drill + position)',
          icon: Download,
          onSelect: () => downloadFiles(fabricationBundle(board)),
        },
        {
          id: 'kicad.output-drill',
          label: 'Drill files (Excellon)',
          icon: Download,
          onSelect: () => downloadFiles(plotDrill(board)),
        },
        {
          id: 'kicad.output-drc-report',
          label: 'DRC report (HTML)',
          icon: Download,
          onSelect: () =>
            downloadFiles([{ filename: 'drc-report.html', content: drcReport(drc, 'html') }]),
        },
        {
          id: 'kicad.output-stackup',
          label: 'Export stackup (.kicad_pcb setup)',
          icon: Download,
          onSelect: () =>
            downloadFiles([{ filename: 'stackup.txt', content: serializeStackup(setup.stackup) }]),
        },
        {
          id: 'kicad.output-position',
          label: 'Pick-and-place position file',
          icon: Download,
          onSelect: () => downloadFiles([positionFile(board)]),
        },
      ],
      panel: {
        label: 'PCB',
        items: [
          {
            id: 'kicad.board-outline',
            label: 'Draw board outline',
            icon: Square,
            onSelect: () => setTool('outline'),
          },
          ...copper.map((layer) => ({
            id: `kicad.board-layer-${layer}`,
            label: `Active layer ${layer}`,
            checked: activeLayer === layer,
            onSelect: () => setActiveLayer(layer),
          })),
        ],
      },
    },
    status: [
      { id: 'kicad.board-layer', label: `${activeLayer} / ${layerPair.secondary}` },
      {
        id: 'kicad.board-nest',
        label: nest.length === 0 ? 'Fully routed' : `${nest.length} unrouted`,
        icon: Waypoints,
      },
      { id: 'kicad.board-drc', label: drc.length === 0 ? 'DRC clean' : `DRC ${drc.length}` },
      {
        id: 'kicad.board-preflight',
        label: preflight(board).ok ? 'Fab ready' : 'Fab preflight issues',
      },
      {
        id: 'kicad.board-cursor',
        label: `${formatMeasurement(cursor[0], preferences.unit, navigator.language, preferences.decimals)}, ${formatMeasurement(cursor[1], preferences.unit, navigator.language, preferences.decimals)}`,
      },
    ],
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: imageTick redraws when a reference image finishes loading
  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = parent.clientWidth * ratio;
    canvas.height = parent.clientHeight * ratio;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    const pxX = (x: number) => boardToScreen(view, [x, 0], flipped, flipAxisX)[0];
    const pxY = (y: number) => view.y + y * view.scale;
    ctx.clearRect(0, 0, parent.clientWidth, parent.clientHeight);
    ctx.fillStyle = boardTheme.background;
    ctx.fillRect(0, 0, parent.clientWidth, parent.clientHeight);
    ctx.fillStyle = boardTheme.grid;
    for (let gx = 0; gx <= 160; gx += grid * 10)
      for (let gy = 0; gy <= 120; gy += grid * 10) ctx.fillRect(pxX(gx), pxY(gy), 1, 1);
    const highlightView = new Map(
      netHighlightView(board, highlightNet, netColours, isolatedNet).map((entry) => [
        entry.netId,
        entry,
      ]),
    );
    const dim = (netId: number) => (highlightView.get(netId)?.alpha ?? 1) < 1;
    const netVisible = (netId: number) => highlightView.get(netId)?.visible !== false;
    const netColour = (netId: number) => highlightView.get(netId)?.colour ?? null;
    // Zones: computed fill rings (even-odd), hatched lines, keepout hatch
    for (const zone of board.zones) {
      if (!netVisible(zone.netId)) continue;
      const settings = normalizeZoneSettings(zone);
      for (const layer of zoneLayers(zone)) {
        if (!visible(layer) || zone.polygon.length < 3) continue;
        const colour = displayColours[layer] ?? '#888';
        const filled = (zone.filledPolygons ?? []).filter((entry) => entry.layer === layer);
        const trace = (polygon: Array<[number, number]>) => {
          polygon.forEach(([x, y], i) => {
            if (i === 0) ctx.moveTo(pxX(x), pxY(y));
            else ctx.lineTo(pxX(x), pxY(y));
          });
          ctx.closePath();
        };
        if (isKeepoutZone(zone)) {
          ctx.beginPath();
          trace(zone.polygon);
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = colour;
          ctx.fill();
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = colour;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (const [a, b] of hatchLines([zone.polygon], 2, 45)) {
            ctx.moveTo(pxX(a[0]), pxY(a[1]));
            ctx.lineTo(pxX(b[0]), pxY(b[1]));
          }
          ctx.globalAlpha = 0.35;
          ctx.stroke();
          ctx.globalAlpha = 1;
          continue;
        }
        if (filled.length && visibility.zoneFill) {
          if (settings.fillMode === 'hatched') {
            ctx.strokeStyle = colour;
            ctx.globalAlpha = dim(zone.netId) ? 0.1 : 0.75;
            ctx.lineWidth = Math.max(1, settings.hatchThickness * view.scale);
            ctx.beginPath();
            for (const [a, b] of hatchLines(
              filled.map((entry) => entry.polygon),
              settings.hatchThickness + settings.hatchGap,
              settings.hatchOrientation,
            )) {
              ctx.moveTo(pxX(a[0]), pxY(a[1]));
              ctx.lineTo(pxX(b[0]), pxY(b[1]));
            }
            ctx.stroke();
          } else {
            ctx.beginPath();
            for (const entry of filled) trace(entry.polygon);
            ctx.globalAlpha = dim(zone.netId) ? 0.05 : 0.45;
            ctx.fillStyle = colour;
            ctx.fill('evenodd');
          }
          ctx.globalAlpha = 1;
        } else {
          ctx.beginPath();
          trace(zone.polygon);
          ctx.globalAlpha = visibility.zoneFill ? (dim(zone.netId) ? 0.05 : 0.18) : 0;
          ctx.fillStyle = colour;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        trace(zone.polygon);
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    // Graphics + outline (slice 25: arcs/textboxes/dimensions/barcodes/
    // tables expand to primitives; reference images draw as guides)
    for (const source of board.graphics) {
      if (!visible(source.layer)) continue;
      if (source.kind === 'image' && source.image?.dataUrl) {
        let img = imageCacheRef.current.get(source.uuid);
        if (!img) {
          img = new Image();
          img.onload = () => setImageTick((tick) => tick + 1);
          img.src = source.image.dataUrl;
          imageCacheRef.current.set(source.uuid, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          ctx.globalAlpha = source.image.opacity;
          ctx.drawImage(
            img,
            pxX(source.start[0]),
            pxY(source.start[1]),
            (source.end[0] - source.start[0]) * view.scale,
            (source.end[1] - source.start[1]) * view.scale,
          );
          ctx.globalAlpha = 1;
        }
        continue;
      }
      for (const graphic of expandGraphicForPlot(source)) {
        ctx.strokeStyle = displayColours[graphic.layer] ?? '#aaa';
        ctx.lineWidth = Math.max(1, graphic.width * view.scale);
        ctx.setLineDash(
          graphic.strokeType === 'dash'
            ? [6, 4]
            : graphic.strokeType === 'dot'
              ? [2, 3]
              : graphic.strokeType?.startsWith('dash_dot')
                ? [8, 3, 2, 3]
                : [],
        );
        ctx.beginPath();
        if (graphic.kind === 'polygon' && graphic.polygon?.length) {
          graphic.polygon.forEach(([x, y], i) => {
            if (i === 0) ctx.moveTo(pxX(x), pxY(y));
            else ctx.lineTo(pxX(x), pxY(y));
          });
          ctx.closePath();
          if (graphic.filled) {
            ctx.fillStyle = ctx.strokeStyle;
            ctx.globalAlpha = 0.85;
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        } else if (graphic.kind === 'rect') {
          ctx.rect(
            pxX(graphic.start[0]),
            pxY(graphic.start[1]),
            (graphic.end[0] - graphic.start[0]) * view.scale,
            (graphic.end[1] - graphic.start[1]) * view.scale,
          );
          if (graphic.filled) {
            ctx.fillStyle = ctx.strokeStyle;
            ctx.fill();
          }
        } else if (graphic.kind === 'circle') {
          const radius = Math.hypot(
            graphic.end[0] - graphic.start[0],
            graphic.end[1] - graphic.start[1],
          );
          ctx.arc(
            pxX(graphic.start[0]),
            pxY(graphic.start[1]),
            radius * view.scale,
            0,
            Math.PI * 2,
          );
          if (graphic.filled) {
            ctx.fillStyle = ctx.strokeStyle;
            ctx.fill();
          }
        } else if (graphic.kind === 'text') {
          ctx.save();
          ctx.translate(pxX(graphic.start[0]), pxY(graphic.start[1]));
          ctx.rotate(((graphic.angle ?? 0) * Math.PI) / 180);
          if (graphic.mirrored) ctx.scale(-1, 1);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.textAlign = graphic.justify ?? 'left';
          ctx.font = `${graphic.italic ? 'italic ' : ''}${graphic.bold ? 'bold ' : ''}${Math.max(8, (graphic.fontSize ?? 1) * view.scale)}px ${preferences.textFont}`;
          ctx.fillText(graphic.text ?? '', 0, 0);
          ctx.restore();
          ctx.setLineDash([]);
          continue;
        } else {
          ctx.moveTo(pxX(graphic.start[0]), pxY(graphic.start[1]));
          ctx.lineTo(pxX(graphic.end[0]), pxY(graphic.end[1]));
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // Origin markers (board + drill/place)
    if (board.origins) {
      const markers = originMarkers(board);
      for (const [marker, colour] of [
        [markers.board, '#f2c14e'],
        [markers.drill, '#4dd1a5'],
      ] as const) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [a, b] of marker.lines) {
          ctx.moveTo(pxX(a[0]), pxY(a[1]));
          ctx.lineTo(pxX(b[0]), pxY(b[1]));
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(
          pxX(marker.centre[0]),
          pxY(marker.centre[1]),
          marker.radius * view.scale,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    }
    // Tracks
    ctx.lineCap = 'round';
    for (const track of board.tracks) {
      if (!visible(track.layer) || !netVisible(track.netId)) continue;
      ctx.globalAlpha = dim(track.netId) ? 0.2 : 1;
      ctx.strokeStyle =
        track.uuid === selected
          ? boardTheme.selection
          : (netColour(track.netId) ?? displayColours[track.layer] ?? '#c83434');
      ctx.lineWidth = Math.max(1.5, track.width * view.scale);
      ctx.beginPath();
      ctx.moveTo(pxX(track.start[0]), pxY(track.start[1]));
      ctx.lineTo(pxX(track.end[0]), pxY(track.end[1]));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Ratsnest (net-class colour/visibility, slice 37)
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    for (const line of visibility.ratsnest
      ? ratsnestView(board, {
          mode: 'all',
          netClassOf: (net) => resolveNetClass(setup, net),
        })
      : []) {
      if (!line.visible || dim(line.netId)) continue;
      ctx.strokeStyle = line.colour ?? boardTheme.ratsnest;
      ctx.beginPath();
      ctx.moveTo(pxX(line.from[0]), pxY(line.from[1]));
      ctx.lineTo(pxX(line.to[0]), pxY(line.to[1]));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Courtyard clearance halos (slice 37)
    if (showHalos) {
      ctx.setLineDash([2, 2]);
      for (const halo of courtyardHalos(board, setup.constraints.minClearance).halos) {
        if (!visible(halo.layer)) continue;
        ctx.strokeStyle = displayColours[halo.layer === 'B.Cu' ? 'B.CrtYd' : 'F.CrtYd'];
        ctx.lineWidth = 1;
        ctx.strokeRect(
          pxX(halo.halo.left),
          pxY(halo.halo.top),
          (halo.halo.right - halo.halo.left) * view.scale,
          (halo.halo.bottom - halo.halo.top) * view.scale,
        );
      }
      ctx.setLineDash([]);
    }
    // Footprints: courtyard, pads, reference
    for (const fp of board.footprints) {
      if (!visible(fp.layer)) continue;
      const isSelected = fp.uuid === selected || selectedSet.includes(fp.uuid);
      ctx.save();
      ctx.translate(pxX(fp.x), pxY(fp.y));
      ctx.rotate((fp.angle * Math.PI) / 180);
      if ((fp.layer === 'B.Cu') !== flipped) ctx.scale(-1, 1);
      ctx.strokeStyle = isSelected
        ? boardTheme.selection
        : displayColours[fp.layer === 'B.Cu' ? 'B.CrtYd' : 'F.CrtYd'];
      ctx.lineWidth = isSelected ? 2 * preferences.selectionWidth : 1;
      ctx.strokeRect(
        (-fp.courtyardWidth / 2) * view.scale,
        (-fp.courtyardHeight / 2) * view.scale,
        fp.courtyardWidth * view.scale,
        fp.courtyardHeight * view.scale,
      );
      for (const pad of fp.pads) {
        if (!netVisible(pad.netId)) continue;
        ctx.globalAlpha = dim(pad.netId) ? 0.25 : 1;
        ctx.fillStyle = netColour(pad.netId) ?? displayColours[padLayer(fp, pad)] ?? '#c83434';
        const w = pad.width * view.scale;
        const h = pad.height * view.scale;
        if (pad.shape === 'circle' || pad.shape === 'oval') {
          ctx.beginPath();
          ctx.ellipse(pad.x * view.scale, pad.y * view.scale, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(pad.x * view.scale - w / 2, pad.y * view.scale - h / 2, w, h);
        if (pad.drill) {
          ctx.fillStyle = '#111';
          ctx.beginPath();
          ctx.arc(
            pad.x * view.scale,
            pad.y * view.scale,
            (pad.drill / 2) * view.scale,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.fillStyle = boardTheme.text;
      ctx.font = `${Math.round(11 * preferences.fontScale)}px ${preferences.textFont}`;
      if (visibility.footprintText)
        ctx.fillText(
          fp.reference,
          pxX(fp.x) - 8,
          pxY(fp.y) - (fp.courtyardHeight / 2) * view.scale - 3,
        );
    }
    // Vias
    for (const via of board.vias) {
      if (!netVisible(via.netId)) continue;
      ctx.globalAlpha = dim(via.netId) ? 0.25 : 1;
      ctx.fillStyle = netColour(via.netId) ?? '#d8b13a';
      ctx.beginPath();
      ctx.arc(pxX(via.x), pxY(via.y), Math.max(2, (via.size / 2) * view.scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(pxX(via.x), pxY(via.y), Math.max(1, (via.drill / 2) * view.scale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // In-progress route / zone
    if (routeStart) {
      ctx.strokeStyle = '#ffd24d';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      routePath(routeStart, cursor, cornerMode, false).forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(pxX(x), pxY(y));
        else ctx.lineTo(pxX(x), pxY(y));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (zonePoints.length > 0) {
      ctx.strokeStyle = '#ffd24d';
      ctx.beginPath();
      [...zonePoints, cursor].forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(pxX(x), pxY(y));
        else ctx.lineTo(pxX(x), pxY(y));
      });
      ctx.stroke();
    }
    // Drag-box selection overlay (slice 44): solid contain, dashed intersect
    if (boxDrag) {
      const rect = dragBoxRect(boxDrag.start, boxDrag.end);
      ctx.strokeStyle = boardTheme.selection;
      ctx.lineWidth = 1;
      ctx.setLineDash(dragBoxMode(boxDrag.start, boxDrag.end) === 'intersect' ? [5, 4] : []);
      ctx.strokeRect(
        pxX(rect.minX),
        pxY(rect.minY),
        (rect.maxX - rect.minX) * view.scale * (flipped ? -1 : 1),
        (rect.maxY - rect.minY) * view.scale,
      );
      ctx.setLineDash([]);
    }
    // DRC markers
    ctx.strokeStyle = '#ff5252';
    ctx.lineWidth = 1.5;
    for (const marker of drc) {
      if (marker.x === undefined || marker.y === undefined) continue;
      ctx.beginPath();
      ctx.moveTo(pxX(marker.x) - 5, pxY(marker.y) - 5);
      ctx.lineTo(pxX(marker.x) + 5, pxY(marker.y) + 5);
      ctx.moveTo(pxX(marker.x) + 5, pxY(marker.y) - 5);
      ctx.lineTo(pxX(marker.x) - 5, pxY(marker.y) + 5);
      ctx.stroke();
    }
  }, [
    board,
    view,
    selected,
    selectedSet,
    highlightNet,
    nest,
    drc,
    routeStart,
    zonePoints,
    cursor,
    visible,
    boardTheme,
    displayColours,
    grid,
    preferences.fontScale,
    preferences.selectionWidth,
    preferences.textFont,
    cornerMode,
    netColours,
    isolatedNet,
    imageTick,
    setup,
    showHalos,
    flipped,
    flipAxisX,
    visibility,
    boxDrag,
  ]);

  const toBoard = (event: React.PointerEvent): [number, number] => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const raw = screenToBoard(
      view,
      [event.clientX - rect.left, event.clientY - rect.top],
      flipped,
      flipAxisX,
    );
    if (!preferences.snapToGrid) return raw;
    const snapped = magneticSnap(
      board,
      { ...setup, grid: normalizeGrid(setup.grid) },
      raw,
      8 / view.scale,
    );
    return snapped.kind === 'grid' ? [snap(raw[0]), snap(raw[1])] : snapped.point;
  };

  const padAt = (x: number, y: number) => {
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        const [px, py] = padPosition(fp, pad);
        if (Math.hypot(px - x, py - y) <= Math.max(pad.width, pad.height) / 2 + 0.3) {
          return { fp, pad, x: px, y: py };
        }
      }
    }
    return null;
  };
  const footprintAt = (x: number, y: number) =>
    [...board.footprints]
      .reverse()
      .find(
        (fp) =>
          Math.abs(fp.x - x) <= fp.courtyardWidth / 2 + 0.5 &&
          Math.abs(fp.y - y) <= fp.courtyardHeight / 2 + 0.5,
      );

  const finishZone = () => {
    if (zonePoints.length < 3) return;
    const netId = highlightNet ?? board.nets.find((n) => n.name === routeNet)?.id ?? 0;
    patch((b) => ({
      ...b,
      zones: [
        ...b.zones,
        {
          uuid: newUuid(),
          netId,
          layer: activeLayer,
          priority: 0,
          clearance: 0.5,
          polygon: zonePoints,
        },
      ],
    }));
    setZonePoints([]);
  };

  return (
    <div className="flex h-full min-h-0">
      <PanelSidebar
        id="kicad-board"
        side="left"
        defaultWidth={224}
        className="flex flex-col gap-2 overflow-y-auto border-r p-2"
      >
        <BoardSidebarLists
          board={board}
          copper={copper}
          hidden={hidden}
          onToggleLayer={(layer) =>
            setHidden((cur) => {
              const next = new Set(cur);
              if (next.has(layer)) next.delete(layer);
              else next.add(layer);
              return next;
            })
          }
          activeLayer={activeLayer}
          onActiveLayer={setActiveLayer}
          placing={placing}
          onPlacing={setPlacing}
          highlightNet={highlightNet}
          onHighlightNet={(netId, netName) => {
            setHighlightNet(netId);
            setRouteNet(netName);
          }}
          nest={nest}
        />
        <PlacementSection
          board={board}
          selectedUuids={selectedSet.length > 0 ? selectedSet : selected ? [selected] : []}
          onChange={onChange}
          onSelect={(uuids) => {
            setSelectedSet(uuids);
            setSelected(uuids[0] ?? null);
          }}
        />
        <PlacementDepthSection
          board={board}
          setup={setup}
          selectedUuids={selectedSet.length > 0 ? selectedSet : selected ? [selected] : []}
          showHalos={showHalos}
          onShowHalos={setShowHalos}
          onChange={onChange}
          onSelect={(uuids) => {
            setSelectedSet(uuids);
            setSelected(uuids[0] ?? null);
          }}
          onEditFootprint={onEditFootprint}
        />
        <RoutingSection
          board={board}
          setup={setup}
          highlightNet={highlightNet}
          selectedFootprintUuid={selected}
          cornerMode={cornerMode}
          onCornerMode={setCornerMode}
          routerMode={routerMode}
          onRouterMode={setRouterMode}
          viaType={viaType}
          onViaType={setViaType}
          routeWidth={routeWidth}
          onRouteWidth={setRouteWidth}
          viaSize={viaSize}
          onViaSize={setViaSize}
          diffPairSize={diffPairSize}
          onDiffPairSize={setDiffPairSize}
          snapToPads={snapToPads}
          onSnapToPads={setSnapToPads}
          optimize={optimizeRoute}
          onOptimize={setOptimizeRoute}
          removeRedundant={removeRedundant}
          onRemoveRedundant={setRemoveRedundant}
          netColour={highlightNet !== null ? (netColours[highlightNet] ?? null) : null}
          onNetColour={(colour) => {
            if (highlightNet === null) return;
            setNetColours((cur) => {
              const next = { ...cur };
              if (colour) next[highlightNet] = colour;
              else delete next[highlightNet];
              return next;
            });
          }}
          isolatedNet={isolatedNet}
          onIsolatedNet={setIsolatedNet}
          onChange={onChange}
        />
        <ZonesSection board={board} setup={setup} onChange={onChange} />
        <GraphicsSection board={board} onChange={onChange} />
        <BoardNavigationSection
          board={board}
          selectedUuid={selected}
          highlightNet={highlightNet}
          onSelect={setSelected}
          onHighlightNet={setHighlightNet}
          onJump={setView}
          visibility={visibility}
          onVisibility={setVisibility}
          kinds={filterKinds}
          onKinds={setFilterKinds}
        />
        <BoardSetupSection
          board={board}
          setup={setup}
          onSetup={applySetup}
          hidden={hidden}
          onHidden={setHidden}
        />
        {selectedFootprint && onCrossProbeSchematic && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onCrossProbeSchematic(selectedFootprint.reference)}
          >
            Highlight {selectedFootprint.reference} in schematic
          </Button>
        )}
        <div className="border-t pt-2 text-xs text-muted-foreground">
          <p>
            {board.footprints.length} footprints · {board.tracks.length} tracks ·{' '}
            {board.vias.length} vias
          </p>
          {drc.slice(0, 6).map((marker) => (
            <button
              key={`${marker.rule}-${marker.message}`}
              type="button"
              className="block text-left text-destructive"
              onClick={() =>
                marker.x !== undefined &&
                setView((v) => ({
                  ...v,
                  x: 200 - (marker.x as number) * v.scale,
                  y: 200 - (marker.y as number) * v.scale,
                }))
              }
            >
              {marker.message}
            </button>
          ))}
        </div>
      </PanelSidebar>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div className="sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label={`PCB canvas. ${board.footprints.length} footprints, ${board.tracks.length} tracks. Tab cycles footprints, R rotates, F flips, Delete removes.`}
          {...ctxAttrs('kicad-board-canvas', { label: 'PCB canvas' })}
          className="h-full w-full touch-none focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
          style={{
            cursor:
              preferences.cursor === 'arrow'
                ? 'default'
                : preferences.cursor === 'dot'
                  ? 'cell'
                  : 'crosshair',
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault();
              setSelected(cycleSelection(board.footprints, selected, event.shiftKey ? -1 : 1));
            } else if (event.key === 'Escape') {
              setSelected(null);
              setSelectedSet([]);
              setBoxDrag(null);
              setTool('select');
            } else if (event.key === 'PageUp' || event.key === 'PageDown') {
              event.preventDefault();
              if (event.shiftKey) {
                const pair = swapLayerPair(normalizeLayerPair(layerPair, copper));
                setLayerPair(pair);
                setActiveLayer(pair.primary);
                setAnnouncement(`Layer pair ${pair.primary} / ${pair.secondary}`);
              } else {
                const layer = cycleLayer(copper, activeLayer, event.key === 'PageUp' ? 1 : -1);
                setActiveLayer(layer);
                setLayerPair((cur) => ({ ...cur, primary: layer }));
                setAnnouncement(`Active layer ${layer}`);
              }
            } else if (event.key === 'Home') {
              event.preventDefault();
              const bounds = boardCatalogueBounds(board);
              if (bounds) setView(zoomFit(bounds, { width: 800, height: 600 }));
            } else if (event.key === 'End') {
              event.preventDefault();
              const item = boardItems(board).find((entry) => entry.uuid === selected);
              if (item) setView(zoomFit(item.bounds, { width: 800, height: 600 }, 120));
            } else if (event.key.toLowerCase() === 'm' && !event.metaKey && !event.ctrlKey) {
              setFlipped((cur) => !cur);
              setAnnouncement(
                flipped ? 'Board view unflipped' : 'Board view flipped (bottom side)',
              );
            } else if (event.key === 'V') {
              const next = nextViaType(viaType);
              setViaType(next);
              setAnnouncement(`Via type ${next}`);
            } else if (event.key === 'v' && tool === 'route' && routeStart) {
              const placed = midRouteVia(
                board,
                cursor,
                highlightNet ?? 0,
                viaType,
                activeLayer,
                setup,
                viaSize,
              if (placed.valid) {
                const points = optimizeRoutePoints(
                  routePath(routeStart, cursor, cornerMode, false),
                  { optimize: optimizeRoute, removeRedundant },
                );
                onChange({
                  ...placed.board,
                  tracks: [
                    ...placed.board.tracks,
                    ...tracksFromPath(points, routeWidth, activeLayer, highlightNet ?? 0),
                  ],
                });
                setActiveLayer(placed.continueLayer);
                setRouteStart(cursor);
                setAnnouncement(`${viaType} via placed, routing on ${placed.continueLayer}`);
              } else setAnnouncement(placed.reason ?? 'Via refused');
            }
          }}
          onWheel={(event) => {
            if (preferences.wheelAction === 'pan' && !event.ctrlKey && !event.metaKey) {
              setView((v) => ({ ...v, x: v.x - event.deltaX, y: v.y - event.deltaY }));
            } else {
              const rect = event.currentTarget.getBoundingClientRect();
              const factor = Math.exp(
                -event.deltaY * (event.ctrlKey || event.metaKey ? 0.01 : 0.002),
              );
              setView((v) =>
                zoomAtPoint(
                  v,
                  [event.clientX - rect.left, event.clientY - rect.top],
                  factor,
                  flipped,
                  flipAxisX,
                ),
              );
            }
          }}
          onPointerMove={(event) => {
            const point = toBoard(event);
            setCursor(point);
            if (panRef.current)
              setView((v) => ({
                ...v,
                x:
                  (panRef.current?.viewX ?? view.x) +
                  event.clientX -
                  (panRef.current?.x ?? event.clientX),
                y:
                  (panRef.current?.viewY ?? view.y) +
                  event.clientY -
                  (panRef.current?.y ?? event.clientY),
              }));
            if (boxDrag) setBoxDrag((cur) => (cur ? { ...cur, end: point } : cur));
            if (dragRef.current) {
              const { uuid, dx, dy } = dragRef.current;
              patch((b) => ({
                ...b,
                footprints: b.footprints.map((fp) =>
                  fp.uuid === uuid && !fp.locked
                    ? { ...fp, x: point[0] - dx, y: point[1] - dy }
                    : fp,
                ),
              }));
            }
          }}
          onPointerDown={(event) => {
            const point = toBoard(event);
            if (event.button === 1 || event.altKey) {
              panRef.current = { x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
              return;
            }
            if (placing) {
              const prefix = placing.split(':')[1]?.[0] ?? 'U';
              const used = new Set(board.footprints.map((fp) => fp.reference));
              let index = 1;
              while (used.has(`${prefix}${index}`)) index++;
              patch((b) => ({
                ...b,
                footprints: [
                  ...b.footprints,
                  instantiateFootprint(placing, `${prefix}${index}`, '', point[0], point[1]),
                ],
              }));
              if (!event.shiftKey) setPlacing(null);
              return;
            }
            if (tool === 'route') {
              const hit = padAt(point[0], point[1]);
              const at: [number, number] = hit
                ? [hit.x, hit.y]
                : (snapRoutePoint(board, point, snapToPads).point as [number, number]);
              if (!routeStart) {
                setRouteStart(at);
                if (hit) {
                  setHighlightNet(hit.pad.netId);
                  setRouteNet(netName(board, hit.pad.netId));
                }
              } else {
                const netId = hit?.pad.netId ?? highlightNet ?? 0;
                const rawPoints =
                  routerMode === 'walk-around'
                    ? walkAroundPath(
                        board,
                        routeStart,
                        at,
                        routeWidth,
                        activeLayer,
                        netId,
                        board.setup.clearance,
                      )
                    : routePath(routeStart, at, cornerMode, false);
                const points = optimizeRoutePoints(rawPoints, {
                  optimize: optimizeRoute,
                  removeRedundant,
                });
                const collisions = routingCollisions(
                  board,
                  points,
                  routeWidth,
                  activeLayer,
                  netId,
                  board.setup.clearance,
                );
                const base =
                  routerMode === 'shove'
                    ? shoveTracks(
                        board,
                        points,
                        routeWidth,
                        activeLayer,
                        netId,
                        board.setup.clearance,
                      ).board
                    : board;
                onChange({
                  ...base,
                  tracks: [
                    ...base.tracks,
                    ...tracksFromPath(points, routeWidth, activeLayer, netId),
                  ],
                });
                setAnnouncement(
                  collisions.length > 0
                    ? `Route placed with ${collisions.length} clearance collision(s)`
                    : 'Route placed',
                );
                setRouteStart(event.shiftKey ? at : null);
              }
              return;
            }
            if (tool === 'via') {
              const otherLayer = activeLayer === 'B.Cu' ? 'F.Cu' : 'B.Cu';
              const placed = placeVia(
                board,
                point,
                highlightNet ?? 0,
                viaType,
                activeLayer,
                otherLayer,
                setup,
                viaSize,
              );
              if (placed.valid) onChange(placed.board);
              setAnnouncement(
                placed.valid ? `${viaType} via placed` : (placed.reason ?? 'Via refused'),
              );
              return;
            }
            if (tool === 'zone') {
              if (event.detail === 2) finishZone();
              else setZonePoints((cur) => [...cur, point]);
              return;
            }
            if (tool === 'outline') {
              if (!routeStart) setRouteStart(point);
              else {
                patch((b) => ({
                  ...b,
                  graphics: [
                    ...b.graphics,
                    {
                      uuid: newUuid(),
                      kind: 'rect' as const,
                      layer: 'Edge.Cuts',
                      start: routeStart,
                      end: point,
                      width: 0.1,
                    },
                  ],
                }));
                setRouteStart(null);
              }
              return;
            }
            const hit = footprintAt(point[0], point[1]);
            if (tool === 'delete') {
              if (hit && !hit.locked) {
                setSelected(hit.uuid);
                patch((b) => ({
                  ...b,
                  footprints: b.footprints.filter((fp) => fp.uuid !== hit.uuid),
                }));
                setSelected(null);
              }
              return;
            }
            clickRef.current = { px: [event.clientX, event.clientY], point };
            if (!hit || event.shiftKey) {
              setBoxDrag({ start: point, end: point, additive: event.shiftKey });
              return;
            }
            setSelected(hit.uuid);
            setSelectedSet([hit.uuid]);
            if (!hit.locked)
              dragRef.current = { uuid: hit.uuid, dx: point[0] - hit.x, dy: point[1] - hit.y };
          }}
          onPointerUp={(event) => {
            const click = clickRef.current;
            clickRef.current = null;
            dragRef.current = null;
            panRef.current = null;
            if (boxDrag) {
              const travelled = click
                ? !isClickTravel(click.px, [event.clientX, event.clientY])
                : false;
              if (travelled) {
                const ids = boxSelect(
                  board,
                  dragBoxRect(boxDrag.start, boxDrag.end),
                  normalizeSelectionFilter({ kinds: filterKinds }),
                  dragBoxMode(boxDrag.start, boxDrag.end),
                );
                const next = boxDrag.additive ? [...new Set([...selectedSet, ...ids])] : ids;
                setSelectedSet(next);
                setSelected(next[0] ?? null);
                setAnnouncement(`${next.length} item(s) selected`);
              } else if (!boxDrag.additive) {
                setSelected(null);
                setSelectedSet([]);
              }
              setBoxDrag(null);
              return;
            }
            if (click && isClickTravel(click.px, [event.clientX, event.clientY])) {
              const item = cycleAtPoint(
                board,
                click.point,
                normalizeSelectionFilter({ kinds: filterKinds }),
                selected,
              );
              if (item) {
                setSelected(item.uuid);
                setSelectedSet([item.uuid]);
                setAnnouncement(`Selected ${item.kind} ${item.label} on ${item.layer}`);
              }
            }
          }}
          onDoubleClick={() => {
            if (tool === 'zone') finishZone();
          }}
        />
        {board.footprints.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <PanelEmpty
              icon={<CircuitBoard />}
              title="PCB layout"
              description="Update PCB from schematic (File menu) to import footprints with nets, or place footprints from the library. Route tracks pad to pad; ratsnest and DRC update live."
            />
          </div>
        )}
        <div className="absolute right-2 bottom-2 flex items-center gap-1">
          <Input
            value={routeNet}
            onChange={(e) => setRouteNet(e.target.value)}
            placeholder="Net"
            aria-label="Route net"
            className="h-8 w-28"
          />
          <Button size="sm" variant="outline" onClick={onUpdateFromSchematic}>
            Update from schematic
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            Import
          </Button>
          <Button size="sm" variant="outline" onClick={exportFile}>
            Export .kicad_pcb
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".kicad_pcb"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (file) onChange(parseBoard(await file.text()));
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
