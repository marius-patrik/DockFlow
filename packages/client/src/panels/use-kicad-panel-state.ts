import type { Board } from '@dockflow/plugin-pcb/functions/board';
import { emptyBoard, serializeBoard } from '@dockflow/plugin-pcb/functions/board';
import type { PcbPreferences } from '@dockflow/plugin-pcb/functions/customisation';
import {
  nearestPinSnap,
  normalizePcbPreferences,
} from '@dockflow/plugin-pcb/functions/customisation';
import { downloadBoardFiles } from '@dockflow/plugin-pcb/functions/download-board-files';
import type { EditableFootprint } from '@dockflow/plugin-pcb/functions/footprint-editor';
import {
  instantiateTemplate,
  templateById,
} from '@dockflow/plugin-pcb/functions/project-templates';
import type { LabelShape, Schematic } from '@dockflow/plugin-pcb/functions/schematic';
import {
  compileNets,
  emptySchematic,
  parseSchematic,
  placedPins,
  serializeSchematic,
} from '@dockflow/plugin-pcb/functions/schematic';
import { runErcProject } from '@dockflow/plugin-pcb/functions/schematic-annotation-erc';
import { snapSheetPoint } from '@dockflow/plugin-pcb/functions/schematic-canvas';
import type { PasteAnnotation } from '@dockflow/plugin-pcb/functions/schematic-clipboard';
import {
  clipboardToText,
  copyToClipboard,
  cutToClipboard,
  parseClipboardText,
  pasteClipboard,
} from '@dockflow/plugin-pcb/functions/schematic-clipboard';
import type {
  SchematicHistory,
  SchematicItemKind,
} from '@dockflow/plugin-pcb/functions/schematic-editor';
import {
  deleteSelection,
  emptyHistory,
  type netHighlight,
  pushHistory,
  redoHistory,
  undoHistory,
} from '@dockflow/plugin-pcb/functions/schematic-editor';
import {
  displayReference,
  placeSymbolUnit,
} from '@dockflow/plugin-pcb/functions/schematic-symbols';
import type { RouteMode } from '@dockflow/plugin-pcb/functions/schematic-wiring';
import type { SymbolDef } from '@dockflow/plugin-pcb/functions/symbol-library';
import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlacingSymbol } from '@/components/kicad/SchematicSymbolsSection';
import type { WiringTool } from '@/components/kicad/SchematicWiringSection';
import {
  fetchSchematicClipboard,
  stashSchematicClipboard,
} from '@/components/kicad/schematic-clipboard-store';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import type { Board } from '@/lib/kicad/board';
import { emptyBoard, serializeBoard } from '@/lib/kicad/board';
import type { PcbPreferences } from '@/lib/kicad/customisation';
import { nearestPinSnap, normalizePcbPreferences } from '@/lib/kicad/customisation';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import type { EditableFootprint } from '@/lib/kicad/footprint-editor';
import { instantiateTemplate, templateById } from '@/lib/kicad/project-templates';
import { readZoneRefillPolicy } from '@/lib/kicad/read-zone-refill-policy';
import { refillZonesForHook } from '@/lib/kicad/refill-zones-for-hook';
import type { LabelShape, Schematic } from '@/lib/kicad/schematic';
import {
  compileNets,
  emptySchematic,
  parseSchematic,
  placedPins,
  serializeSchematic,
} from '@/lib/kicad/schematic';
import { runErcProject } from '@/lib/kicad/schematic-annotation-erc';
import { snapSheetPoint } from '@/lib/kicad/schematic-canvas';
import type { PasteAnnotation } from '@/lib/kicad/schematic-clipboard';
  clipboardToText,
  copyToClipboard,
  cutToClipboard,
  parseClipboardText,
  pasteClipboard,
} from '@/lib/kicad/schematic-clipboard';
import type { SchematicHistory, SchematicItemKind } from '@/lib/kicad/schematic-editor';
  deleteSelection,
  emptyHistory,
  type netHighlight,
  pushHistory,
  redoHistory,
  undoHistory,
} from '@/lib/kicad/schematic-editor';
import { displayReference, placeSymbolUnit } from '@/lib/kicad/schematic-symbols';
import type { RouteMode } from '@/lib/kicad/schematic-wiring';
import type { SymbolDef } from '@/lib/kicad/symbol-library';
import { useTRPC } from '@/lib/trpc';

type Tool = WiringTool;
export const DEFAULT_GRID = 1.27;

export function useKicadPanelState() {
  const { data: session, isPending } = useSession();
  const { t, i18n } = useTranslation();
  const [preferences, setPreferences] = useState<PcbPreferences>(() =>
    normalizePcbPreferences(null),
  );
  const [announcement, setAnnouncement] = useState('');
  const prefsAccountRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const [schematic, setSchematic] = useState<Schematic>(() => emptySchematic());
  const [board, setBoard] = useState<Board>(() => emptyBoard());
  const [sheetStack, setSheetStack] = useState<
    Array<{ name: string; file: string; parent: Schematic }>
  >([]);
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
    | 'preferences'
    | 'verification'
    | 'project'
    | 'fields'
  >('schematic');
  const subEditorRef = useRef(subEditor);
  subEditorRef.current = subEditor;
  const [tool, setTool] = useState<Tool>('select');
  const [routeMode, setRouteMode] = useState<RouteMode>('orthogonal');
  const [labelKind, setLabelKind] = useState<Schematic['labels'][number]['kind']>('label');
  const [labelShape, setLabelShape] = useState<LabelShape>('input');
  const [placing, setPlacing] = useState<PlacingSymbol | null>(null);
  const [lastPlacedLibId, setLastPlacedLibId] = useState<string | null>(null);
  const [symbolEditorSeed, setSymbolEditorSeed] = useState<{
    def: SymbolDef;
    copy: boolean;
    nonce: number;
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [footprintEditorSeed, setFootprintEditorSeed] = useState<{
    footprint: EditableFootprint;
    nonce: number;
  } | null>(null);
  const [probeFootprintUuid, setProbeFootprintUuid] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionFilter, setSelectionFilter] = useState<SchematicItemKind[]>([]);
  const [hoverNet, setHoverNet] = useState<ReturnType<typeof netHighlight> | null>(null);
  const [boxDrag, setBoxDrag] = useState<{
    start: [number, number];
    current: [number, number];
  } | null>(null);
  const [history, setHistory] = useState<SchematicHistory>(() => emptyHistory(emptySchematic()));
  const schematicRef = useRef(schematic);
  schematicRef.current = schematic;
  const commitSchematic = useCallback((label: string, next: Schematic) => {
    setSchematic(next);
    setHistory((current) => pushHistory(current, label, next));
  }, []);
  const resetSchematic = useCallback((next: Schematic, label: string) => {
    setSchematic(next);
    setHistory(emptyHistory(next, label));
    setSelected(null);
    setSelectedIds([]);
  }, []);
  const enterSheet = useCallback(
    (sheetUuid: string) => {
      const current = schematicRef.current;
      const sheet = current.sheets.find((candidate) => candidate.uuid === sheetUuid);
      if (!sheet) return;
      setSheetStack((stack) => [...stack, { name: sheet.name, file: sheet.file, parent: current }]);
      resetSchematic(current.subsheets[sheet.file] ?? emptySchematic(), `Enter ${sheet.name}`);
    },
    [resetSchematic],
  );
  const leaveSheet = useCallback(
    (depth: number) => {
      setSheetStack((stack) => {
        if (depth >= stack.length) return stack;
        let document = schematicRef.current;
        for (let index = stack.length - 1; index >= depth; index--) {
          const frame = stack[index] as { name: string; file: string; parent: Schematic };
          document = {
            ...frame.parent,
            subsheets: { ...frame.parent.subsheets, [frame.file]: document },
          };
        }
        resetSchematic(document, depth === 0 ? 'Root sheet' : `Leave to ${stack[depth - 1]?.name}`);
        return stack.slice(0, depth);
      });
    },
    [resetSchematic],
  );
  const hierarchyRoot = useMemo(() => {
    let document = schematic;
    for (let index = sheetStack.length - 1; index >= 0; index--) {
      const frame = sheetStack[index] as { name: string; file: string; parent: Schematic };
      document = {
        ...frame.parent,
        subsheets: { ...frame.parent.subsheets, [frame.file]: document },
      };
    }
    return document;
  }, [schematic, sheetStack]);
  const undoSchematic = useCallback(() => {
    setHistory((current) => {
      const next = undoHistory(current);
      const step = next.steps[next.index];
      if (step) setSchematic(step.schematic);
      return next;
    });
  }, []);
  const redoSchematic = useCallback(() => {
    setHistory((current) => {
      const next = redoHistory(current);
      const step = next.steps[next.index];
      if (step) setSchematic(step.schematic);
      return next;
    });
  }, []);
  const selectIds = useCallback((ids: string[], primary: string | null) => {
    setSelectedIds(ids);
    setSelected(primary);
  }, []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const commitRoot = useCallback(
    (label: string, next: Schematic) => {
      // Annotation/ERC settings live on the root document; applying
      // them returns to the root sheet so the fold-back stays exact.
      setSheetStack([]);
      commitSchematic(label, next);
    },
    [commitSchematic],
  );
  const locateMarker = useCallback(
    (marker: {
      uuid?: string | undefined;
      x?: number | undefined;
      y?: number | undefined;
      sheetName?: string | undefined;
    }) => {
      if (
        marker.uuid &&
        schematicRef.current.symbols.some((symbol) => symbol.uuid === marker.uuid)
      ) {
        selectIds([marker.uuid], marker.uuid);
      }
      if (marker.x !== undefined && marker.y !== undefined) {
        const parent = canvasRef.current?.parentElement;
        if (parent) {
          setView((current) => ({
            ...current,
            x: parent.clientWidth / 2 - (marker.x as number) * current.scale,
            y: parent.clientHeight / 2 - (marker.y as number) * current.scale,
          }));
        }
      }
      if (marker.sheetName && marker.sheetName !== 'Root') {
        setAnnouncement(`ERC marker on sheet ${marker.sheetName}`);
      }
    },
    [selectIds],
  );
  const [wireStart, setWireStart] = useState<[number, number] | null>(null);
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const [inlineEdit, setInlineEdit] = useState<
    | { kind: 'label'; x: number; y: number; text: string }
    | { kind: 'value'; uuid: string; text: string }
    | null
  >(null);
  const [view, setView] = useState({ x: 40, y: 40, scale: 4 });
  const [relativeOrigin, setRelativeOrigin] = useState<[number, number]>([0, 0]);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [cursorActive, setCursorActive] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteAnnotation, setPasteAnnotation] = useState<PasteAnnotation>('reannotate');
  const pasteAnnotationRef = useRef(pasteAnnotation);
  pasteAnnotationRef.current = pasteAnnotation;
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const dragRef = useRef<{
    uuids: string[];
    start: [number, number];
    origin: Schematic;
    moved: boolean;
  } | null>(null);
  const panRef = useRef<{ x: number; y: number; viewX: number; viewY: number } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; scale: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const account = session?.user?.id;
    if (!account || prefsAccountRef.current === account) return;
    prefsAccountRef.current = account;
    try {
      const raw = readScopedMirror(`dockflow-kicad-prefs-${account}`);
      if (raw) setPreferences(normalizePcbPreferences(JSON.parse(raw)));
    } catch {
      // Corrupt persisted preferences fall back to defaults.
    }
  }, [session?.user?.id]);
  const updatePreferences = useCallback((next: PcbPreferences) => {
    const normalized = normalizePcbPreferences(next);
    setPreferences(normalized);
    const account = prefsAccountRef.current;
    if (account) {
      try {
        writeScopedMirror(`dockflow-kicad-prefs-${account}`, JSON.stringify(normalized));
      } catch {
        // Storage full/blocked: preferences still apply for the session.
      }
    }
  }, []);
  const grid = preferences.gridMm.schematic ?? DEFAULT_GRID;
  const nets = useMemo(() => compileNets(schematic), [schematic]);
  const erc = useMemo(() => runErcProject(hierarchyRoot).markers, [hierarchyRoot]);
  const selectedSymbol = schematic.symbols.find((symbol) => symbol.uuid === selected);

  // Alt is the snap-override modifier (KiCad): placement, wire
  // endpoints and dragging all route through here (slice 42).
  const toSheet = useCallback(
    (event: {
      clientX: number;
      clientY: number;
      currentTarget: EventTarget;
      altKey?: boolean;
    }): [number, number] => {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const raw = {
        x: (event.clientX - rect.left - view.x) / view.scale,
        y: (event.clientY - rect.top - view.y) / view.scale,
      };
      // snapToPins: endpoints land exactly on a nearby pin connection
      // point (within one grid pitch) instead of only on the grid.
      if (preferences.snapToPins && !event.altKey) {
        const pins = schematicRef.current.symbols.flatMap((placed) =>
          placedPins(schematicRef.current, placed),
        );
        const pin = nearestPinSnap(raw, pins, grid);
        if (pin) return [pin.x, pin.y];
      }
      const snapped = snapSheetPoint(raw, grid, preferences.snapToGrid, event.altKey ?? false);
      return [snapped.x, snapped.y];
    },
    [view, grid, preferences.snapToGrid, preferences.snapToPins],
  );

  const placeSymbol = useCallback(
    (placingSymbol: PlacingSymbol, x: number, y: number): boolean => {
      const result = placeSymbolUnit(schematicRef.current, placingSymbol.def, {
        x,
        y,
        unit: placingSymbol.unit,
        bodyStyle: placingSymbol.bodyStyle,
        reference: placingSymbol.reference,
      });
      commitSchematic(
        `Place ${displayReference(result.schematic, result.placed)}`,
        result.schematic,
      );
      selectIds([result.placed.uuid], result.placed.uuid);
      setLastPlacedLibId(placingSymbol.def.libId);
      if (result.nextUnit) {
        // Keep the chooser armed on the next unplaced unit of the package.
        setPlacing({ ...placingSymbol, unit: result.nextUnit, reference: result.placed.reference });
        return true;
      }
      return false;
    },
    [commitSchematic, selectIds],
  );

  const deleteSelected = useCallback(() => {
    const ids = selectedIds.length > 0 ? selectedIds : selected ? [selected] : [];
    if (ids.length === 0) return;
    commitSchematic(
      ids.length > 1 ? `Delete ${ids.length} items` : 'Delete item',
      deleteSelection(schematicRef.current, ids),
    );
    selectIds([], null);
  }, [selected, selectedIds, commitSchematic, selectIds]);

  const copySelectionToClipboard = useCallback(
    (cut: boolean) => {
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active.closest('input, textarea, [contenteditable="true"]')
      )
        return;
      const ids =
        selectedIdsRef.current.length > 0 ? selectedIdsRef.current : selected ? [selected] : [];
      if (ids.length === 0) return;
      const accountKey = session?.user?.id ?? 'anonymous';
      if (cut) {
        const result = cutToClipboard(schematicRef.current, ids);
        stashSchematicClipboard(accountKey, clipboardToText(result.payload));
        commitSchematic('Cut selection', result.schematic);
        selectIds([], null);
        setAnnouncement(`Cut ${result.counts.total} item(s)`);
      } else {
        const result = copyToClipboard(schematicRef.current, ids);
        stashSchematicClipboard(accountKey, clipboardToText(result.payload));
        setAnnouncement(`Copied ${result.counts.total} item(s)`);
      }
    },
    [commitSchematic, selectIds, selected, session?.user?.id],
  );

  const pasteFromClipboard = useCallback(async () => {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.closest('input, textarea, [contenteditable="true"]')
    )
      return;
    const text = await fetchSchematicClipboard(session?.user?.id ?? 'anonymous');
    const payload = text ? parseClipboardText(text) : null;
    if (!payload) {
      setAnnouncement('Clipboard holds no schematic items');
      return;
    }
    const result = pasteClipboard(schematicRef.current, payload, {
      annotation: pasteAnnotationRef.current,
      at: cursorRef.current,
    });
    commitSchematic('Paste', result.schematic);
    selectIds(result.newUuids, result.newUuids[0] ?? null);
    setAnnouncement([`Pasted ${result.counts.total} item(s)`, ...result.warnings].join(' · '));
  }, [commitSchematic, selectIds, session?.user?.id]);

  const rotateSelected = useCallback(() => {
    if (!selected) return;
    const current = schematicRef.current;
    commitSchematic('Rotate symbol', {
      ...current,
      symbols: current.symbols.map((symbol) =>
        symbol.uuid === selected ? { ...symbol, angle: (symbol.angle + 90) % 360 } : symbol,
      ),
    });
  }, [selected, commitSchematic]);

  const exportFile = useCallback(() => {
    downloadBoardFiles([
      { filename: 'schematic.kicad_sch', content: serializeSchematic(schematic) },
    ]);
  }, [schematic]);

  const importFile = useCallback(
    async (file: File) => {
      resetSchematic(parseSchematic(await file.text()), `Import ${file.name}`);
    },
    [resetSchematic],
  );

  const trpc = useTRPC();
  const archiveProject = useMutation(trpc.kicad.project.archive.mutationOptions());
  const refillZones = useMutation(trpc.kicad.zones.refill.mutationOptions());
  const downloadArchive = useCallback(async () => {
    // Refill-on-save hook: the archived board carries fresh zone fill
    // when the policy asks; a refill failure aborts the save.
    let saveBoard = board;
    try {
      const result = await refillZonesForHook(board, 'save', readZoneRefillPolicy(), (input) =>
        refillZones.mutateAsync({ board: input as never }),
      );
      saveBoard = result.board;
      if (result.refilled) {
        setBoard(result.board);
        setAnnouncement(`${result.reports.length} zone layer(s) refilled before save`);
      }
    } catch (error) {
      setAnnouncement(
        `Save aborted: zone refill failed (${error instanceof Error ? error.message : 'unknown error'})`,
      );
      return;
    }
    const files = instantiateTemplate(templateById('blank'), 'dockflow').map((file) =>
      file.path.endsWith('.kicad_sch')
        ? { ...file, text: serializeSchematic(schematic) }
        : file.path.endsWith('.kicad_pcb')
          ? { ...file, text: serializeBoard(saveBoard) }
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
  }, [archiveProject, board, refillZones, schematic]);

  // --- Slice 19 (§13): command catalogue, keybindings, announcements ---
  const downloadText = useCallback((filename: string, content: string, type = 'text/plain') => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);
  return {
    session,
    isPending,
    t,
    i18n,
    preferences,
    setPreferences,
    announcement,
    setAnnouncement,
    prefsAccountRef,
    searchInputRef,
    preferencesRef,
    schematic,
    setSchematic,
    board,
    setBoard,
    sheetStack,
    setSheetStack,
    subEditor,
    setSubEditor,
    subEditorRef,
    tool,
    setTool,
    routeMode,
    setRouteMode,
    labelKind,
    setLabelKind,
    labelShape,
    setLabelShape,
    placing,
    setPlacing,
    lastPlacedLibId,
    setLastPlacedLibId,
    symbolEditorSeed,
    setSymbolEditorSeed,
    selected,
    setSelected,
    footprintEditorSeed,
    setFootprintEditorSeed,
    probeFootprintUuid,
    setProbeFootprintUuid,
    selectedIds,
    setSelectedIds,
    selectionFilter,
    setSelectionFilter,
    hoverNet,
    setHoverNet,
    boxDrag,
    setBoxDrag,
    history,
    setHistory,
    schematicRef,
    commitSchematic,
    resetSchematic,
    enterSheet,
    leaveSheet,
    hierarchyRoot,
    undoSchematic,
    redoSchematic,
    selectIds,
    canvasRef,
    commitRoot,
    locateMarker,
    wireStart,
    setWireStart,
    cursor,
    setCursor,
    inlineEdit,
    setInlineEdit,
    view,
    setView,
    relativeOrigin,
    setRelativeOrigin,
    spaceHeld,
    setSpaceHeld,
    cursorActive,
    setCursorActive,
    fileRef,
    pasteAnnotation,
    setPasteAnnotation,
    pasteAnnotationRef,
    cursorRef,
    selectedIdsRef,
    dragRef,
    panRef,
    pointersRef,
    pinchRef,
    updatePreferences,
    grid,
    nets,
    erc,
    selectedSymbol,
    toSheet,
    placeSymbol,
    deleteSelected,
    copySelectionToClipboard,
    pasteFromClipboard,
    rotateSelected,
    exportFile,
    importFile,
    trpc,
    archiveProject,
    downloadArchive,
    downloadText,
  };
}

export type KicadPanelState = ReturnType<typeof useKicadPanelState> & {
  hitSymbol: (x: number, y: number) => Schematic['symbols'][number] | undefined;
  updatePcb: () => void;
  pcbReducedMotion: boolean;
};
