import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useContextActions } from '@/lib/context-target';
import type { Board, FootprintInstance } from '@/lib/kicad/board';
import { LAYER_COLOURS, ratsnest, serializeBoard } from '@/lib/kicad/board';
import { resolveLayerDisplay, themeColours } from '@/lib/kicad/board-appearance';
import { drcReport, runDrcFull } from '@/lib/kicad/board-drc';
import type { BoardDesignSetup } from '@/lib/kicad/board-setup';
import type { Board, FootprintInstance } from '@dockflow/plugin-pcb/functions/board';
import { LAYER_COLOURS, ratsnest, serializeBoard } from '@dockflow/plugin-pcb/functions/board';
import { resolveLayerDisplay, themeColours } from '@dockflow/plugin-pcb/functions/board-appearance';
import { drcReport, runDrcFull } from '@dockflow/plugin-pcb/functions/board-drc';
import type { BoardDesignSetup } from '@dockflow/plugin-pcb/functions/board-setup';
import { useContextActions } from '@dockflow/lib/context-target';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import type { Board, FootprintInstance } from '../../functions/board';
import { LAYER_COLOURS, ratsnest, serializeBoard } from '../../functions/board';
import { resolveLayerDisplay, themeColours } from '../../functions/board-appearance';
import { drcReport, runDrcFull } from '../../functions/board-drc';
import type { BoardDesignSetup } from '../../functions/board-setup';
import {
  boardLayersForSetup,
  copperLayerNames,
  defaultBoardDesignSetup,
  stackupThicknessMm,
} from '../../functions/board-setup';
import type { PcbPreferences } from '../../functions/customisation';
import {
  assignLayerColours,
  contextCommandIdsFor,
  DEFAULT_PCB_PREFERENCES,
  markerAnnouncement,
  normalizePcbPreferences,
  PCB_COMMANDS,
  selectionAnnouncement,
  snapValue,
  themeById,
} from '@/lib/kicad/customisation';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { fabricationBundle } from '@/lib/kicad/manufacturing';
import { readZoneRefillPolicy } from '@/lib/kicad/read-zone-refill-policy';
import { refillZonesForHook } from '@/lib/kicad/refill-zones-for-hook';
import type { CornerMode, RouterMode, ViaSize, ViaType } from '@/lib/kicad/routing';
} from '@dockflow/plugin-pcb/functions/customisation';
import { downloadBoardFiles } from '@dockflow/plugin-pcb/functions/download-board-files';
import { fabricationBundle } from '@dockflow/plugin-pcb/functions/manufacturing';
import type {
  CornerMode,
  RouterMode,
  ViaSize,
  ViaType,
} from '@dockflow/plugin-pcb/functions/routing';
import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useContextActions } from '@/lib/context-target';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
} from '../../functions/customisation';
import { downloadBoardFiles } from '../../functions/download-board-files';
import { fabricationBundle } from '../../functions/manufacturing';
import type { CornerMode, RouterMode, ViaSize, ViaType } from '../../functions/routing';
import { getPcbHost } from '../pcb-host/get-pcb-host';

type Tool = 'select' | 'route' | 'via' | 'zone' | 'outline' | 'delete';
const DEFAULT_GRID = 0.25;

export interface BoardEditorProps {
  board: Board;
  onChange: (board: Board) => void;
  onUpdateFromSchematic: () => void;
  preferences?: PcbPreferences;
  probeFootprintUuid?: string | null;
  onCrossProbeSchematic?: (reference: string) => void;
  onEditFootprint?: (footprint: FootprintInstance) => void;
}

export function useBoardEditorState({
  board,
  onChange,
  onUpdateFromSchematic,
  preferences: preferencesInput,
  probeFootprintUuid,
  onCrossProbeSchematic,
  onEditFootprint,
}: BoardEditorProps) {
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
  const [viaSize, setViaSize] = useState<ViaSize>(() => ({
    diameter: board.setup.viaSize,
    drill: board.setup.viaDrill,
  }));
  const [diffPairSize, setDiffPairSize] = useState({ width: 0.2, gap: 0.2 });
  const [snapToPads, setSnapToPads] = useState(true);
  const [optimize, setOptimize] = useState(true);
  const [removeRedundant, setRemoveRedundant] = useState(true);
  const [netColour, setNetColour] = useState<string | null>(null);
  const [isolatedNet, setIsolatedNet] = useState(false);
  const [zonePoints, setZonePoints] = useState<Array<[number, number]>>([]);
  const trpc = getPcbHost().usePcbApi();
  const refillZonesMutation = useMutation(trpc.kicad.zones.refill.mutationOptions());
  const [placing, setPlacing] = useState<string | null>(null);
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const [view, setView] = useState({ x: 30, y: 30, scale: 6 });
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
    if (!selected && selectedSet.length === 0) return;
    // A chain selection deletes every selected segment; locked items stay.
    const uuids = new Set(selectedSet.length > 0 ? selectedSet : selected ? [selected] : []);
    patch((b) => ({
      ...b,
      footprints: b.footprints.filter((fp) => !uuids.has(fp.uuid) || fp.locked),
      tracks: b.tracks.filter((t) => !uuids.has(t.uuid) || t.locked),
      vias: b.vias.filter((v) => !uuids.has(v.uuid) || v.locked),
      zones: b.zones.filter((z) => !uuids.has(z.uuid)),
      graphics: b.graphics.filter((g) => !uuids.has(g.uuid)),
    }));
    setSelected(null);
    setSelectedSet([]);
  }, [patch, selected, selectedSet]);

  // Refill-on-export hook: fresh zone fill (policy permitting) is
  // merged into the board and used for the export; a refill failure
  // aborts the export instead of writing stale copper.
  const boardForExport = useCallback(async (): Promise<Board | null> => {
    try {
      const result = await refillZonesForHook(board, 'export', readZoneRefillPolicy(), (input) =>
        refillZonesMutation.mutateAsync({ board: input as never }),
      );
      if (result.refilled) {
        onChange(result.board);
        setAnnouncement(`${result.reports.length} zone layer(s) refilled before export`);
      }
      return result.board;
    } catch (error) {
      setAnnouncement(
        `Export aborted: zone refill failed (${error instanceof Error ? error.message : 'unknown error'})`,
      );
      return null;
    }
  }, [board, onChange, refillZonesMutation]);
  const exportFile = useCallback(async () => {
    const exportBoard = await boardForExport();
    if (exportBoard) {
      downloadBoardFiles([{ filename: 'board.kicad_pcb', content: serializeBoard(exportBoard) }]);
    }
  }, [boardForExport]);
  const exportFabrication = useCallback(async () => {
    const exportBoard = await boardForExport();
    if (exportBoard) downloadBoardFiles(fabricationBundle(exportBoard));
  }, [boardForExport]);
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
          fireAndForget('kicad board export', exportFile());
          break;
        case 'kicad.pcb.drc':
          downloadFiles([{ filename: 'drc-report.html', content: drcReport(drc, 'html') }]);
          break;
        case 'kicad.pcb.fabrication':
          fireAndForget('kicad fabrication export', exportFabrication());
          break;
        default:
          break;
      }
    },
    [
      board,
      deleteSelected,
      drc,
      exportFabrication,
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
      if (getShellHost().activePanelId() !== 'kicad') return null;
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
  return {
    board,
    onChange,
    onUpdateFromSchematic,
    preferencesInput,
    probeFootprintUuid,
    onCrossProbeSchematic,
    onEditFootprint,
    preferences,
    boardTheme,
    layerNamesKey,
    layerColours,
    grid,
    snap,
    announcement,
    setAnnouncement,
    tool,
    setTool,
    activeLayer,
    setActiveLayer,
    hidden,
    setHidden,
    selected,
    setSelected,
    selectedSet,
    setSelectedSet,
    highlightNet,
    setHighlightNet,
    routeStart,
    setRouteStart,
    routeNet,
    setRouteNet,
    cornerMode,
    setCornerMode,
    routerMode,
    setRouterMode,
    viaType,
    setViaType,
    routeWidth,
    setRouteWidth,
    viaSize,
    setViaSize,
    diffPairSize,
    setDiffPairSize,
    snapToPads,
    setSnapToPads,
    optimize,
    setOptimize,
    removeRedundant,
    setRemoveRedundant,
    netColour,
    setNetColour,
    isolatedNet,
    setIsolatedNet,
    zonePoints,
    setZonePoints,
    trpc,
    refillZonesMutation,
    placing,
    setPlacing,
    cursor,
    setCursor,
    view,
    setView,
    canvasRef,
    fileRef,
    dragRef,
    panRef,
    imageCacheRef,
    imageTick,
    setImageTick,
    setup,
    setSetup,
    showHalos,
    setShowHalos,
    copper,
    nest,
    drc,
    selectedFootprint,
    visible,
    displayColours,
    patch,
    applySetup,
    rotateSelected,
    flipSelected,
    deleteSelected,
    exportFile,
    exportFabrication,
    downloadFiles,
    runBoardCommand,
  };
}

export type BoardEditorState = ReturnType<typeof useBoardEditorState>;
