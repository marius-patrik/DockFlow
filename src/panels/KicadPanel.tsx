import { useMutation } from '@tanstack/react-query';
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
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Board3dView } from '@/components/kicad/Board3dView';
import { BoardEditor } from '@/components/kicad/BoardEditor';
import { BoardSyncSection } from '@/components/kicad/BoardSyncSection';
import { CalculatorsPanel } from '@/components/kicad/CalculatorsPanel';
import { DesignBlocksSection } from '@/components/kicad/DesignBlocksSection';
import { FieldsPanel } from '@/components/kicad/FieldsPanel';
import { FootprintEditor } from '@/components/kicad/FootprintEditor';
import { LibrariesPanel } from '@/components/kicad/LibrariesPanel';
import { OutputsPanel } from '@/components/kicad/OutputsPanel';
import { PreferencesPanel } from '@/components/kicad/PreferencesPanel';
import { ProjectPanel } from '@/components/kicad/ProjectPanel';
import { SchematicCanvasSection } from '@/components/kicad/SchematicCanvasSection';
import { SchematicChecksSection } from '@/components/kicad/SchematicChecksSection';
import { SchematicDirectivesSection } from '@/components/kicad/SchematicDirectivesSection';
import { SchematicEditSection } from '@/components/kicad/SchematicEditSection';
import { SchematicGraphicsSection } from '@/components/kicad/SchematicGraphicsSection';
import { SchematicHierarchySection } from '@/components/kicad/SchematicHierarchySection';
import {
  type PlacingSymbol,
  SchematicSymbolsSection,
} from '@/components/kicad/SchematicSymbolsSection';
import { SchematicWiringSection, type WiringTool } from '@/components/kicad/SchematicWiringSection';
import { ScriptingPanel } from '@/components/kicad/ScriptingPanel';
import { SimulationPanel } from '@/components/kicad/SimulationPanel';
import { SymbolEditor } from '@/components/kicad/SymbolEditor';
import {
  fetchSchematicClipboard,
  stashSchematicClipboard,
} from '@/components/kicad/schematic-clipboard-store';
import { TransferPanel } from '@/components/kicad/TransferPanel';
import { VerificationPanel } from '@/components/kicad/VerificationPanel';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelEmpty, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { registerCommand } from '@/lib/keybindings';
import {
  type Board,
  emptyBoard,
  FOOTPRINT_LIBRARY,
  serializeBoard,
  updateBoardFromSchematic,
} from '@/lib/kicad/board';
import {
  contextCommandIdsFor,
  cycleSelection,
  formatMeasurement,
  markerAnnouncement,
  mirrorItem,
  nearestPinSnap,
  normalizePcbPreferences,
  nudgeItem,
  pcbTouchTargetMinHeightPx,
  resolvePcbReducedMotion,
  PCB_COMMANDS,
  type PcbPreferences,
  searchPcbOmnibar,
  selectionAnnouncement,
  themeById,
} from '@/lib/kicad/customisation';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { type EditableFootprint, editableFromBoardFootprint } from '@/lib/kicad/footprint-editor';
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
  type LabelShape,
  newUuid,
  nextReference,
  parseSchematic,
  placedPins,
  type Schematic,
  serializeSchematic,
  symbolDefFor,
} from '@/lib/kicad/schematic';
import { runErcProject } from '@/lib/kicad/schematic-annotation-erc';
import {
  coordinateReadout,
  cursorGeometry,
  pinchView,
  rulerTicks,
  snapSheetPoint,
  visibleGrid,
  wheelView,
  zoomPercent,
} from '@/lib/kicad/schematic-canvas';
import { annotateSchematic, ercReport, exportNetlist } from '@/lib/kicad/schematic-checks';
import {
  clipboardToText,
  copyToClipboard,
  cutToClipboard,
  dragSelection,
  type PasteAnnotation,
  parseClipboardText,
  pasteClipboard,
} from '@/lib/kicad/schematic-clipboard';
import {
  boxSelect,
  deleteSelection,
  emptyHistory,
  historyState,
  netHighlight,
  pushHistory,
  redoHistory,
  type SchematicHistory,
  type SchematicItemKind,
  undoHistory,
  zoomPreset,
} from '@/lib/kicad/schematic-editor';
import { displayReference, placeSymbolUnit } from '@/lib/kicad/schematic-symbols';
import {
  addWire,
  placeLabel,
  type RouteMode,
  routeWire,
  snapEndpoint,
  toggleJunction,
  toggleNoConnect,
} from '@/lib/kicad/schematic-wiring';
import {
  BUILTIN_SYMBOLS,
  type SymbolDef,
  searchSymbols,
  symbolGraphicsFor,
} from '@/lib/kicad/symbol-library';
import { useOmnibarContribution } from '@/lib/omnibar';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

type Tool = WiringTool;
const subEditorLabel = (mode: string) =>
  mode === 'pcb' ? 'PCB' : mode === '3d' ? '3D' : mode[0]?.toUpperCase() + mode.slice(1);
const DEFAULT_GRID = 1.27;

/**
 * KiCad panel slice 1 (docs/plans/kicad-editor.md §9.1-2): schematic
 * editor over the native .kicad_sch model — symbol library sidebar,
 * placement, orthogonal wiring, labels, ERC/netlist status, import and
 * export of real KiCad files. Tools live in the global toolbar.
 */
export function KicadPanel() {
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
    (marker: { uuid?: string; x?: number; y?: number; sheetName?: string }) => {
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
      const raw = localStorage.getItem(`dockflow-kicad-prefs-${account}`);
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
        localStorage.setItem(`dockflow-kicad-prefs-${account}`, JSON.stringify(normalized));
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
      const snapped = snapSheetPoint(
        raw,
        grid,
        preferences.snapToGrid,
        event.altKey ?? false,
      );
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

  // --- Slice 19 (§13): command catalogue, keybindings, announcements ---
  const downloadText = useCallback((filename: string, content: string, type = 'text/plain') => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);
  const commandHandlers = useMemo<Record<string, () => void>>(() => {
    const show = (editor: typeof subEditor) => () => setSubEditor(editor);
    const nudge = (dx: number, dy: number) => () => {
      if (!selected) return;
      const step = preferencesRef.current.gridMm.schematic ?? DEFAULT_GRID;
      commitSchematic('Nudge symbol', {
        ...schematicRef.current,
        symbols: nudgeItem(schematicRef.current.symbols, selected, dx * step, dy * step),
      });
    };
    const dispatchBoard = (id: string) => () => {
      setSubEditor('pcb');
      window.dispatchEvent(new CustomEvent('dockflow:kicad-command', { detail: { id } }));
    };
    return {
      'kicad.editor.schematic': show('schematic'),
      'kicad.editor.pcb': show('pcb'),
      'kicad.editor.symbol': show('symbol'),
      'kicad.editor.footprint': show('footprint'),
      'kicad.editor.3d': show('3d'),
      'kicad.editor.calculators': show('calculators'),
      'kicad.editor.simulation': show('simulation'),
      'kicad.editor.outputs': show('outputs'),
      'kicad.editor.transfer': show('transfer'),
      'kicad.editor.libraries': show('libraries'),
      'kicad.editor.scripting': show('scripting'),
      'kicad.editor.preferences': show('preferences'),
      'kicad.help': show('preferences'),
      'kicad.updatePcb': () => {
        setBoard((current) => updateBoardFromSchematic(current, schematic).board);
        setSubEditor('pcb');
      },
      'kicad.annotate': () =>
        commitSchematic('Annotate schematic', annotateSchematic(schematicRef.current).schematic),
      'kicad.archive': () => void downloadArchive(),
      'kicad.schematic.select': () => setTool('select'),
      'kicad.schematic.addSymbol': () => {
        setSubEditor('schematic');
        requestAnimationFrame(() => searchInputRef.current?.focus());
      },
      'kicad.schematic.wire': () => setTool('wire'),
      'kicad.schematic.label': () => setTool('label'),
      'kicad.schematic.deleteTool': () => setTool('delete'),
      'kicad.schematic.rotate': rotateSelected,
      'kicad.schematic.mirrorX': () => {
        if (selected)
          commitSchematic('Mirror symbol X', {
            ...schematicRef.current,
            symbols: mirrorItem(schematicRef.current.symbols, selected, 'x'),
          });
      },
      'kicad.schematic.mirrorY': () => {
        if (selected)
          commitSchematic('Mirror symbol Y', {
            ...schematicRef.current,
            symbols: mirrorItem(schematicRef.current.symbols, selected, 'y'),
          });
      },
      'kicad.schematic.duplicate': () => {
        const source = schematic.symbols.find((symbol) => symbol.uuid === selected);
        if (!source) return;
        const copy = {
          ...source,
          uuid: newUuid(),
          reference: nextReference(schematic, source.reference.replace(/\d+$/, '') || 'U'),
          x: source.x + (preferencesRef.current.gridMm.schematic ?? DEFAULT_GRID) * 4,
        };
        commitSchematic(`Duplicate ${source.reference}`, {
          ...schematicRef.current,
          symbols: [...schematicRef.current.symbols, copy],
        });
        selectIds([copy.uuid], copy.uuid);
      },
      'kicad.schematic.copy': () => copySelectionToClipboard(false),
      'kicad.schematic.cut': () => copySelectionToClipboard(true),
      'kicad.schematic.paste': () => void pasteFromClipboard(),
      'kicad.schematic.delete': deleteSelected,
      'kicad.schematic.editValue': () => {
        const source = schematic.symbols.find((symbol) => symbol.uuid === selected);
        if (source) setInlineEdit({ kind: 'value', uuid: source.uuid, text: source.value });
      },
      'kicad.schematic.nudgeLeft': nudge(-1, 0),
      'kicad.schematic.nudgeRight': nudge(1, 0),
      'kicad.schematic.nudgeUp': nudge(0, -1),
      'kicad.schematic.nudgeDown': nudge(0, 1),
      'kicad.schematic.zoomIn': () =>
        setView((current) => ({ ...current, scale: Math.min(20, current.scale * 1.25) })),
      'kicad.schematic.zoomOut': () =>
        setView((current) => ({ ...current, scale: Math.max(1, current.scale * 0.8) })),
      'kicad.schematic.zoomFit': () => setView({ x: 40, y: 40, scale: 4 }),
      'kicad.schematic.new': () => resetSchematic(emptySchematic(), 'New schematic'),
      'kicad.schematic.import': () => fileRef.current?.click(),
      'kicad.schematic.export': exportFile,
      'kicad.schematic.erc': () => downloadText('erc-report.txt', ercReport(erc, 'text')),
      'kicad.schematic.netlist': () =>
        downloadText('netlist.net', exportNetlist(schematic, 'kicad')),
      'kicad.schematic.bom': () => {
        const file = bomFile(schematic);
        downloadText(file.filename, file.content, 'text/csv');
      },
      'kicad.pcb.select': dispatchBoard('kicad.pcb.select'),
      'kicad.pcb.route': dispatchBoard('kicad.pcb.route'),
      'kicad.pcb.via': dispatchBoard('kicad.pcb.via'),
      'kicad.pcb.zone': dispatchBoard('kicad.pcb.zone'),
      'kicad.pcb.outline': dispatchBoard('kicad.pcb.outline'),
      'kicad.pcb.rotate': dispatchBoard('kicad.pcb.rotate'),
      'kicad.pcb.flip': dispatchBoard('kicad.pcb.flip'),
      'kicad.pcb.delete': dispatchBoard('kicad.pcb.delete'),
      'kicad.pcb.fillZones': dispatchBoard('kicad.pcb.fillZones'),
      'kicad.pcb.import': dispatchBoard('kicad.pcb.import'),
      'kicad.pcb.export': dispatchBoard('kicad.pcb.export'),
      'kicad.pcb.drc': dispatchBoard('kicad.pcb.drc'),
      'kicad.pcb.fabrication': dispatchBoard('kicad.pcb.fabrication'),
    };
  }, [
    commitSchematic,
    copySelectionToClipboard,
    deleteSelected,
    pasteFromClipboard,
    downloadArchive,
    downloadText,
    erc,
    exportFile,
    resetSchematic,
    rotateSelected,
    selectIds,
    schematic,
    selected,
  ]);
  const commandHandlersRef = useRef(commandHandlers);
  commandHandlersRef.current = commandHandlers;
  useEffect(() => {
    const disposers = PCB_COMMANDS.map((command) =>
      registerCommand({
        id: command.id,
        label: command.label,
        category: `PCB · ${command.editor}`,
        defaultBinding:
          preferences.keymapPreset === 'kicad' ? command.kicadBinding : command.dockflowBinding,
        when: () =>
          useAppStore.getState().activePanelId === 'kicad' &&
          (command.editor === 'global' || command.editor === subEditorRef.current),
        handler: () => {
          const handler = commandHandlersRef.current[command.id];
          if (handler) handler();
          else
            window.dispatchEvent(
              new CustomEvent('dockflow:kicad-command', { detail: { id: command.id } }),
            );
        },
      }),
    );
    return () => {
      for (const dispose of disposers) dispose();
    };
  }, [preferences.keymapPreset]);
  useContextActions(
    [
      'kicad-symbol',
      'kicad-wire',
      'kicad-label',
      'kicad-footprint',
      'kicad-pad',
      'kicad-track',
      'kicad-via',
      'kicad-zone',
      'kicad-net',
      'kicad-sheet',
      'kicad-canvas',
      'kicad-board-canvas',
    ],
    (target) => {
      if (useAppStore.getState().activePanelId !== 'kicad') return null;
      const uuid = target.payload.uuid;
      if (target.type === 'kicad-symbol' && uuid && uuid !== selected) setSelected(uuid);
      return contextCommandIdsFor(target.type).map((id) => ({
        id: `kicad.ctx.${id}`,
        label: PCB_COMMANDS.find((command) => command.id === id)?.label ?? id,
        onSelect: () => commandHandlersRef.current[id]?.(),
      }));
    },
  );
  useEffect(() => {
    if (!preferences.announceSelection) return;
    setAnnouncement(
      selectionAnnouncement(
        selectedSymbol
          ? {
              label: `${selectedSymbol.reference} ${selectedSymbol.value}`,
              x: selectedSymbol.x,
              y: selectedSymbol.y,
            }
          : null,
        i18n.language,
        preferences.unit,
        preferences.decimals,
      ),
    );
  }, [
    i18n.language,
    preferences.announceSelection,
    preferences.decimals,
    preferences.unit,
    selectedSymbol,
  ]);
  useEffect(() => {
    if (!preferences.announceMarkers || erc.length === 0) return;
    setAnnouncement(markerAnnouncement(erc, 'ERC', i18n.language));
  }, [erc, i18n.language, preferences.announceMarkers]);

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
                onSelect: () => resetSchematic(emptySchematic(), 'New schematic'),
              },
              {
                id: 'kicad.new-from-template',
                label: 'New from template',
                icon: FilePlus2,
                submenu: BUILTIN_TEMPLATES.map((template) => ({
                  id: `kicad.template.${template.id}`,
                  label: `${template.category}: ${template.name}`,
                  onSelect: () => {
                    resetSchematic(emptySchematic(), `New from template ${template.name}`);
                    setBoard(templateBoard(template));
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
                onSelect: () =>
                  commitSchematic(
                    'Annotate schematic',
                    annotateSchematic(schematicRef.current).schematic,
                  ),
              },
              {
                id: 'kicad.annotate-reset',
                label: 'Re-annotate (reset, fill gaps)',
                icon: Tag,
                onSelect: () =>
                  commitSchematic(
                    'Re-annotate schematic',
                    annotateSchematic(schematicRef.current, {
                      existing: 'reset',
                      fillGaps: true,
                    }).schematic,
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
                  onSelect: () => resetSchematic(emptySchematic(), 'Clear sheet'),
                },
                {
                  id: 'kicad.preferences',
                  label: t('pcbPrefs.preferences'),
                  onSelect: () => setSubEditor('preferences'),
                },
                {
                  id: 'kicad.place',
                  label: 'Place symbol',
                  icon: CircuitBoard,
                  submenu: BUILTIN_SYMBOLS.map((def) => ({
                    id: `kicad.place.${def.libId}`,
                    label: `${def.libId} — ${def.description}`,
                    onSelect: () => setPlacing({ def, unit: 1, bodyStyle: 1 }),
                  })),
                },
              ],
            },
          },
          status: [
            { id: 'kicad.nets', label: `${nets.length} nets`, icon: Waypoints },
            { id: 'kicad.erc', label: erc.length === 0 ? 'ERC clean' : `ERC ${erc.length}` },
            {
              id: 'kicad.cursor',
              label: (() => {
                const readout = coordinateReadout(
                  { x: cursor[0], y: cursor[1] },
                  { x: relativeOrigin[0], y: relativeOrigin[1] },
                );
                const fmt = (value: number) =>
                  formatMeasurement(value, preferences.unit, i18n.language, preferences.decimals);
                return `${t('pcbCanvas.absolute')} ${fmt(readout.absolute.x)}, ${fmt(readout.absolute.y)} · ${t('pcbCanvas.relative')} ${fmt(readout.relative.x)}, ${fmt(readout.relative.y)} · ${t('pcbCanvas.zoom', { percent: Math.round(zoomPercent(view)) })}`;
              })(),
            },
          ],
        },
  );

  useOmnibarContribution('kicad', {
    placeholder: 'Search symbols, footprints, nets, sheets, commands…',
    modeLabel: 'PCB',
    icon: CircuitBoard,
    emptySuggestionsLabel: 'No matches',
    suggestions: (value) =>
      searchPcbOmnibar(
        {
          symbols: searchSymbols(value).map((def) => ({
            libId: def.libId,
            description: def.description,
          })),
          footprints: Object.keys(FOOTPRINT_LIBRARY).map((libId) => ({
            libId,
            description: 'Footprint',
          })),
          nets: nets.map((net) => net.name),
          sheets: ['schematic'],
        },
        value,
      ).map((entry) => ({
        id: `kicad-omnibar:${entry.id}`,
        label: entry.label,
        description: entry.description,
        icon: CircuitBoard,
        group: entry.group,
        onSelect: () => {
          if (entry.kind === 'symbol') {
            const def = searchSymbols(entry.label)[0];
            if (def) {
              setSubEditor('schematic');
              setPlacing({ def, unit: 1, bodyStyle: 1 });
            }
          } else if (entry.kind === 'footprint') {
            setSubEditor('pcb');
          } else if (entry.kind === 'net') {
            setSubEditor('schematic');
          } else if (entry.kind === 'sheet') {
            setSubEditor('schematic');
          } else if (entry.kind === 'command') {
            commandHandlersRef.current[entry.id.replace('command:', '')]?.();
          }
        },
      })),
    onSubmit: (value) => {
      const match = searchSymbols(value)[0];
      if (match) setPlacing({ def: match, unit: 1, bodyStyle: 1 });
    },
  });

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
    const theme = themeById(preferences.schematicTheme).schematic;
    const foreground = theme.symbol;
    const muted = theme.grid;
    const accent = theme.wire;
    const toScreenX = (x: number) => view.x + x * view.scale;
    const toScreenY = (y: number) => view.y + y * view.scale;
    ctx.clearRect(0, 0, parent.clientWidth, parent.clientHeight);
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, parent.clientWidth, parent.clientHeight);
    // Grid (slice 42): viewport-clipped dots or lines at the
    // configured spacing, major every 5th, show/hide + style prefs.
    if (preferences.showGrid) {
      const visible = visibleGrid(
        view,
        { width: parent.clientWidth, height: parent.clientHeight },
        grid,
      );
      ctx.globalAlpha = 0.9;
      if (preferences.gridStyle === 'lines') {
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1;
        for (const line of visible.xs) {
          ctx.globalAlpha = line.major ? 0.55 : 0.25;
          ctx.beginPath();
          ctx.moveTo(toScreenX(line.at), 0);
          ctx.lineTo(toScreenX(line.at), parent.clientHeight);
          ctx.stroke();
        }
        for (const line of visible.ys) {
          ctx.globalAlpha = line.major ? 0.55 : 0.25;
          ctx.beginPath();
          ctx.moveTo(0, toScreenY(line.at));
          ctx.lineTo(parent.clientWidth, toScreenY(line.at));
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = muted;
        for (const xLine of visible.xs) {
          for (const yLine of visible.ys) {
            ctx.globalAlpha = xLine.major && yLine.major ? 0.95 : 0.6;
            ctx.fillRect(toScreenX(xLine.at), toScreenY(yLine.at), 1, 1);
          }
        }
      }
      ctx.globalAlpha = 1;
    }
    for (const wire of schematic.wires) {
      const highlighted = hoverNet?.wireUuids.includes(wire.uuid);
      const isSelectedWire = selectedIds.includes(wire.uuid);
      ctx.strokeStyle = isSelectedWire ? theme.selection : (wire.color ?? accent);
      ctx.lineWidth =
        highlighted || isSelectedWire ? 3.5 : wire.kind === 'bus' ? 4 : (wire.width ?? 1.5);
      ctx.beginPath();
      wire.points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(toScreenX(x), toScreenY(y));
        else ctx.lineTo(toScreenX(x), toScreenY(y));
      });
      ctx.stroke();
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    for (const entry of schematic.busEntries) {
      ctx.beginPath();
      ctx.moveTo(toScreenX(entry.x), toScreenY(entry.y));
      ctx.lineTo(toScreenX(entry.x + entry.dx), toScreenY(entry.y + entry.dy));
      ctx.stroke();
    }
    ctx.strokeStyle = theme.selection;
    for (const nc of schematic.noConnects) {
      ctx.beginPath();
      ctx.moveTo(toScreenX(nc.x) - 4, toScreenY(nc.y) - 4);
      ctx.lineTo(toScreenX(nc.x) + 4, toScreenY(nc.y) + 4);
      ctx.moveTo(toScreenX(nc.x) + 4, toScreenY(nc.y) - 4);
      ctx.lineTo(toScreenX(nc.x) - 4, toScreenY(nc.y) + 4);
      ctx.stroke();
    }
    if (wireStart) {
      ctx.strokeStyle = accent;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      routeWire(wireStart, cursor, routeMode).forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(toScreenX(x), toScreenY(y));
        else ctx.lineTo(toScreenX(x), toScreenY(y));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = theme.junction;
    for (const junction of schematic.junctions) {
      ctx.beginPath();
      ctx.arc(toScreenX(junction.x), toScreenY(junction.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `${Math.round(12 * preferences.fontScale)}px ${preferences.textFont}`;
    for (const label of schematic.labels) {
      ctx.fillStyle =
        selectedIds.includes(label.uuid) || hoverNet?.labelUuids.includes(label.uuid)
          ? theme.selection
          : (label.color ?? theme.label);
      ctx.save();
      ctx.translate(toScreenX(label.x), toScreenY(label.y));
      ctx.rotate(((label.angle ?? 0) * Math.PI) / 180);
      ctx.font = `${label.bold ? 'bold ' : ''}${label.italic ? 'italic ' : ''}${Math.round(((label.fontSize ?? 1.27) / 1.27) * 12 * preferences.fontScale)}px ${preferences.textFont}`;
      if (label.kind === 'netclass_flag') {
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(5, 0);
        ctx.lineTo(0, 5);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillText(label.netClass ?? label.text, 8, -3);
      } else {
        ctx.fillText(label.text, 3, -3);
      }
      ctx.restore();
    }
    for (const sheet of schematic.sheets) {
      ctx.strokeStyle = foreground;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(
        toScreenX(sheet.x),
        toScreenY(sheet.y),
        sheet.width * view.scale,
        sheet.height * view.scale,
      );
      ctx.fillStyle = theme.text;
      ctx.fillText(sheet.name, toScreenX(sheet.x), toScreenY(sheet.y) - 6);
      ctx.fillStyle = theme.label;
      ctx.fillText(sheet.file, toScreenX(sheet.x), toScreenY(sheet.y + sheet.height) + 14);
      for (const pin of sheet.pins) {
        ctx.fillStyle = theme.pin;
        ctx.beginPath();
        ctx.arc(toScreenX(pin.x), toScreenY(pin.y), 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.text;
        const inward = pin.x <= sheet.x + sheet.width / 2;
        ctx.fillText(pin.name, toScreenX(pin.x) + (inward ? 6 : -6), toScreenY(pin.y) + 3);
      }
    }
    for (const placed of schematic.symbols) {
      const def = symbolDefFor(schematic, placed.libId);
      const isSelected = placed.uuid === selected || selectedIds.includes(placed.uuid);
      ctx.save();
      ctx.translate(toScreenX(placed.x), toScreenY(placed.y));
      ctx.rotate((placed.angle * Math.PI) / 180);
      if (placed.mirror === 'y') ctx.scale(-1, 1);
      if (placed.mirror === 'x') ctx.scale(1, -1);
      ctx.strokeStyle = isSelected ? theme.selection : foreground;
      ctx.lineWidth = isSelected ? 2 * preferences.selectionWidth : 1.4;
      const sx = (x: number) => x * view.scale;
      const sy = (y: number) => -y * view.scale;
      for (const graphic of def
        ? symbolGraphicsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1)
        : []) {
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
      ctx.fillStyle = theme.text;
      ctx.fillText(
        displayReference(schematic, placed),
        toScreenX(placed.x) + 10,
        toScreenY(placed.y) - 8,
      );
      ctx.fillStyle = theme.text;
      ctx.fillText(placed.value, toScreenX(placed.x) + 10, toScreenY(placed.y) + 14);
      ctx.fillStyle = theme.pin;
      for (const pin of placedPins(schematic, placed)) {
        ctx.beginPath();
        ctx.arc(toScreenX(pin.x), toScreenY(pin.y), 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (boxDrag) {
      const [x1, y1] = boxDrag.start;
      const [x2, y2] = boxDrag.current;
      ctx.strokeStyle = theme.selection;
      ctx.lineWidth = 1;
      ctx.setLineDash(x2 >= x1 ? [] : [5, 4]);
      ctx.strokeRect(
        toScreenX(Math.min(x1, x2)),
        toScreenY(Math.min(y1, y2)),
        Math.abs(x2 - x1) * view.scale,
        Math.abs(y2 - y1) * view.scale,
      );
      ctx.setLineDash([]);
    }
    if (placing) {
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = accent;
      ctx.strokeRect(toScreenX(cursor[0]) - 10, toScreenY(cursor[1]) - 10, 20, 20);
      ctx.globalAlpha = 1;
    }
    // Relative origin marker (slice 42).
    if (relativeOrigin[0] !== 0 || relativeOrigin[1] !== 0) {
      const ox = toScreenX(relativeOrigin[0]);
      const oy = toScreenY(relativeOrigin[1]);
      ctx.strokeStyle = theme.selection;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.moveTo(ox - 9, oy);
      ctx.lineTo(ox + 9, oy);
      ctx.moveTo(ox, oy - 9);
      ctx.lineTo(ox, oy + 9);
      ctx.stroke();
    }
    // Rulers (slice 42): top + left strips with nice-step ticks.
    if (preferences.showRulers) {
      const viewport = { width: parent.clientWidth, height: parent.clientHeight };
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, viewport.width, 18);
      ctx.fillRect(0, 0, 18, viewport.height);
      ctx.strokeStyle = muted;
      ctx.fillStyle = theme.text;
      ctx.lineWidth = 1;
      ctx.font = '9px sans-serif';
      for (const tick of rulerTicks(view, viewport, 'x')) {
        ctx.beginPath();
        ctx.moveTo(tick.px, tick.major ? 8 : 13);
        ctx.lineTo(tick.px, 18);
        ctx.stroke();
        if (tick.major) ctx.fillText(tick.label, tick.px + 2, 9);
      }
      for (const tick of rulerTicks(view, viewport, 'y')) {
        ctx.beginPath();
        ctx.moveTo(tick.major ? 8 : 13, tick.px);
        ctx.lineTo(18, tick.px);
        ctx.stroke();
        if (tick.major) {
          ctx.save();
          ctx.translate(9, tick.px - 2);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText(tick.label, 0, 0);
          ctx.restore();
        }
      }
    }
    // Drawn cursor per preference (slice 42).
    if (cursorActive) {
      const geometry = cursorGeometry(preferences.cursor, { x: cursor[0], y: cursor[1] }, view, {
        width: parent.clientWidth,
        height: parent.clientHeight,
      });
      ctx.strokeStyle = theme.selection;
      ctx.lineWidth = 1.2;
      for (const segment of geometry.segments) {
        ctx.beginPath();
        ctx.moveTo(segment.x1, segment.y1);
        ctx.lineTo(segment.x2, segment.y2);
        ctx.stroke();
      }
      if (geometry.dotRadius > 0) {
        ctx.fillStyle = theme.selection;
        ctx.beginPath();
        ctx.arc(toScreenX(cursor[0]), toScreenY(cursor[1]), geometry.dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [
    schematic,
    view,
    selected,
    selectedIds,
    hoverNet,
    boxDrag,
    wireStart,
    cursor,
    placing,
    preferences,
    grid,
    routeMode,
    relativeOrigin,
    cursorActive,
  ]);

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
  const pcbReducedMotion = resolvePcbReducedMotion(
    preferences,
    typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  return (
    <div
      className="flex h-full min-h-0 flex-col"
      data-pcb-reduced-motion={pcbReducedMotion ? 'reduce' : 'full'}
      style={
        pcbReducedMotion
          ? ({ '--pcb-motion-duration': '0ms' } as CSSProperties)
          : undefined
      }
    >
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
            'preferences',
            'verification',
            'project',
            'fields',
          ] as const
        ).map((mode) => (
          <Button
            key={mode}
            size="sm"
            role="tab"
            aria-selected={subEditor === mode}
            variant={subEditor === mode ? 'default' : 'ghost'}
            style={{ minHeight: pcbTouchTargetMinHeightPx(preferences) }}
            onClick={() => setSubEditor(mode)}
          >
            {subEditorLabel(mode)}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={updatePcb}>
          Update PCB from schematic
        </Button>
      </div>
      {subEditor === 'fields' ? (
        <FieldsPanel
          schematic={schematic}
          onChange={setSchematic}
          accountKey={session?.user?.id ?? 'anonymous'}
        />
      ) : subEditor === 'project' ? (
        <ProjectPanel
          board={board}
          schematic={schematic}
          accountKey={session?.user?.id ?? 'anonymous'}
          onSchematicChange={(next) => commitSchematic('Title block', next)}
          onBoardChange={setBoard}
        />
      ) : subEditor === 'verification' ? (
        <VerificationPanel />
      ) : subEditor === 'preferences' ? (
        <PreferencesPanel preferences={preferences} onChange={updatePreferences} />
      ) : subEditor === 'calculators' ? (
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
        <SymbolEditor seed={symbolEditorSeed} />
      ) : subEditor === 'footprint' ? (
        <FootprintEditor seed={footprintEditorSeed} />
      ) : subEditor === '3d' ? (
        <div className="min-h-0 flex-1">
          <Board3dView
            board={board}
            accountKey={session?.user?.id ?? 'anonymous'}
            onCrossProbe={(reference) => {
              const footprint = board.footprints.find((entry) => entry.reference === reference);
              if (footprint) setProbeFootprintUuid(footprint.uuid);
              const symbol = schematic.symbols.find((entry) => entry.reference === reference);
              if (symbol) {
                setSelected(symbol.uuid);
                setSelectedIds([symbol.uuid]);
              }
            }}
          />
        </div>
      ) : subEditor === 'pcb' ? (
        <div className="min-h-0 flex-1">
          <BoardEditor
            board={board}
            onChange={setBoard}
            onUpdateFromSchematic={updatePcb}
            preferences={preferences}
            probeFootprintUuid={probeFootprintUuid}
            onCrossProbeSchematic={(reference) => {
              const symbol = schematic.symbols.find((entry) => entry.reference === reference);
              if (symbol) {
                setSelected(symbol.uuid);
                setSelectedIds([symbol.uuid]);
              }
              setSubEditor('schematic');
            }}
            onEditFootprint={(footprint) => {
              setFootprintEditorSeed({
                footprint: editableFromBoardFootprint(footprint),
                nonce: Date.now(),
              });
              setSubEditor('footprint');
            }}
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <PanelSidebar
            id="kicad"
            side="left"
            defaultWidth={224}
            className="flex flex-col gap-2 overflow-y-auto border-r p-2"
          >
            <SchematicSymbolsSection
              schematic={schematic}
              accountKey={session?.user?.id ?? 'anonymous'}
              selectedUuid={selected}
              placing={placing}
              lastPlacedLibId={lastPlacedLibId}
              searchRef={searchInputRef}
              onPlacingChange={setPlacing}
              onCommit={commitSchematic}
              onEditInSymbolEditor={(def, copy) => {
                setSymbolEditorSeed({ def, copy, nonce: Date.now() });
                setSubEditor('symbol');
              }}
            />
            <SchematicEditSection
              schematic={schematic}
              selectionIds={selectedIds.length > 0 ? selectedIds : selected ? [selected] : []}
              primaryId={selected}
              historyLabel={historyState(history).label}
              canUndo={historyState(history).canUndo}
              canRedo={historyState(history).canRedo}
              onSelect={selectIds}
              onCommit={commitSchematic}
              onUndo={undoSchematic}
              onRedo={redoSchematic}
              onCentre={(x, y) => {
                const parent = canvasRef.current?.parentElement;
                if (!parent) return;
                setView((current) => ({
                  ...current,
                  x: parent.clientWidth / 2 - x * current.scale,
                  y: parent.clientHeight / 2 - y * current.scale,
                }));
              }}
              onZoomPreset={(preset) => {
                const parent = canvasRef.current?.parentElement;
                if (!parent) return;
                setView((current) =>
                  zoomPreset(
                    preset,
                    schematicRef.current,
                    selectedIds.length > 0 ? selectedIds : selected ? [selected] : [],
                    { width: parent.clientWidth, height: parent.clientHeight },
                    current,
                  ),
                );
              }}
              onFilterChange={setSelectionFilter}
              cursor={cursor}
              accountKey={session?.user?.id ?? 'anonymous'}
              pasteAnnotation={pasteAnnotation}
              onPasteAnnotationChange={setPasteAnnotation}
            />
            <SchematicCanvasSection
              preferences={preferences}
              onPreferencesChange={updatePreferences}
              cursor={cursor}
              relativeOrigin={relativeOrigin}
              onSetOrigin={() => setRelativeOrigin(cursor)}
              onResetOrigin={() => setRelativeOrigin([0, 0])}
              view={view}
            />
            <SchematicWiringSection
              schematic={schematic}
              tool={tool}
              routeMode={routeMode}
              labelKind={labelKind}
              labelShape={labelShape}
              cursor={cursor}
              selectedWireId={
                schematic.wires.find((wire) => selectedIds.includes(wire.uuid))?.uuid ?? null
              }
              onToolChange={setTool}
              onRouteModeChange={setRouteMode}
              onLabelKindChange={setLabelKind}
              onLabelShapeChange={setLabelShape}
              onCommit={commitSchematic}
            />
            <SchematicDirectivesSection
              schematic={schematic}
              selectedUuid={selected}
              onCommit={commitSchematic}
            />
            <SchematicHierarchySection
              schematic={schematic}
              root={hierarchyRoot}
              breadcrumb={['Root', ...sheetStack.map((frame) => frame.name)]}
              selectedSymbolUuids={schematic.symbols
                .filter((symbol) => selectedIds.includes(symbol.uuid) || symbol.uuid === selected)
                .map((symbol) => symbol.uuid)}
              onCommit={commitSchematic}
              onEnter={enterSheet}
              onLeave={leaveSheet}
            />
            <SchematicChecksSection
              schematic={schematic}
              root={hierarchyRoot}
              selectedUuid={selected}
              selectedUuids={selectedIds.length > 0 ? selectedIds : selected ? [selected] : []}
              onCommit={commitSchematic}
              onCommitRoot={commitRoot}
              onLocate={locateMarker}
            />
            <BoardSyncSection
              board={board}
              schematic={schematic}
              selectedSymbol={selectedSymbol ?? null}
              onApplyBoard={setBoard}
              onBackAnnotate={(next) => commitSchematic('Back-annotate from PCB', next)}
              onCrossProbeBoard={(footprintUuid) => {
                setProbeFootprintUuid(footprintUuid);
                setSubEditor('pcb');
              }}
            />
            <SchematicGraphicsSection schematic={schematic} onCommit={commitSchematic} />
            <DesignBlocksSection
              schematic={schematic}
              accountKey={session?.user?.id ?? 'anonymous'}
              selectionIds={selectedIds.length > 0 ? selectedIds : selected ? [selected] : []}
              onCommit={commitSchematic}
              onSelect={(ids) => selectIds(ids, ids[0] ?? null)}
            />
            <div className="border-t pt-2 text-xs text-muted-foreground">
              <p>
                {schematic.symbols.length} symbols · {nets.length} nets
                {hoverNet?.netName ? ` · net ${hoverNet.netName}` : ''}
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
            <div className="sr-only" role="status" aria-live="polite">
              {announcement}
            </div>
            <canvas
              ref={canvasRef}
              tabIndex={0}
              aria-label={`Schematic canvas. ${schematic.symbols.length} symbols, ${nets.length} nets. Tab cycles symbols, arrow keys nudge, R rotates, Delete removes.`}
              {...ctxAttrs('kicad-canvas', { label: 'Schematic canvas' })}
              className="h-full w-full touch-none focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
              style={{
                cursor: spaceHeld ? 'grab' : preferences.cursor === 'arrow' ? 'default' : 'none',
              }}
              onPointerEnter={() => setCursorActive(true)}
              onPointerLeave={() => setCursorActive(false)}
              onKeyDown={(event) => {
                if (event.key === ' ') {
                  event.preventDefault();
                  setSpaceHeld(true);
                } else if (
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.altKey &&
                  event.key.toLowerCase() === 'o'
                ) {
                  if (event.shiftKey) setRelativeOrigin([0, 0]);
                  else setRelativeOrigin(cursor);
                } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
                  event.preventDefault();
                  if (event.shiftKey) redoSchematic();
                  else undoSchematic();
                } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
                  event.preventDefault();
                  redoSchematic();
                } else if (event.key === 'Tab') {
                  event.preventDefault();
                  const next = cycleSelection(schematic.symbols, selected, event.shiftKey ? -1 : 1);
                  selectIds(next ? [next] : [], next);
                } else if (event.key === 'Escape') {
                  selectIds([], null);
                  setPlacing(null);
                  setWireStart(null);
                  setTool('select');
                } else if (
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.altKey &&
                  'wbljx'.includes(event.key.toLowerCase())
                ) {
                  const key = event.key.toLowerCase();
                  setTool(
                    key === 'w'
                      ? 'wire'
                      : key === 'b'
                        ? 'bus'
                        : key === 'l'
                          ? 'label'
                          : key === 'j'
                            ? 'junction'
                            : 'no-connect',
                  );
                } else if (event.key === 'Enter' && placing) {
                  placeSymbol(placing, cursor[0], cursor[1]);
                  if (!event.shiftKey) setPlacing(null);
                }
              }}
              onKeyUp={(event) => {
                if (event.key === ' ') setSpaceHeld(false);
              }}
              onBlur={() => setSpaceHeld(false)}
              onWheel={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setView((current) =>
                  wheelView(
                    current,
                    {
                      deltaX: event.deltaX,
                      deltaY: event.deltaY,
                      deltaMode: event.deltaMode,
                      ctrlKey: event.ctrlKey,
                      metaKey: event.metaKey,
                      anchorPx: { x: event.clientX - rect.left, y: event.clientY - rect.top },
                      viewport: { width: rect.width, height: rect.height },
                    },
                    preferences.wheelAction,
                    event.shiftKey,
                  ),
                );
              }}
              onPointerMove={(event) => {
                if (event.pointerType === 'touch' && !preferences.touchEnabled) return;
                if (pointersRef.current.has(event.pointerId)) {
                  pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                }
                if (pointersRef.current.size === 2 && pinchRef.current) {
                  const [a, b] = [...pointersRef.current.values()];
                  const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
                  const rect = event.currentTarget.getBoundingClientRect();
                  const previousMid = {
                    x: pinchRef.current.x - rect.left,
                    y: pinchRef.current.y - rect.top,
                  };
                  const nextMid = {
                    x: (a!.x + b!.x) / 2 - rect.left,
                    y: (a!.y + b!.y) / 2 - rect.top,
                  };
                  const ratio =
                    preferences.pinchZoom && pinchRef.current.distance > 0
                      ? distance / pinchRef.current.distance
                      : 1;
                  setView((current) =>
                    pinchView(
                      current,
                      previousMid,
                      preferences.twoFingerPan ? nextMid : previousMid,
                      ratio,
                    ),
                  );
                  pinchRef.current = {
                    distance,
                    scale: view.scale,
                    x: (a!.x + b!.x) / 2,
                    y: (a!.y + b!.y) / 2,
                  };
                  return;
                }
                const point = toSheet(event);
                setCursor(point);
                if (boxDrag) setBoxDrag({ ...boxDrag, current: point });
                if (!dragRef.current && !panRef.current && tool === 'select' && !placing) {
                  const highlight = netHighlight(schematicRef.current, {
                    x: point[0],
                    y: point[1],
                  });
                  const key = highlight.wireUuids.join(',');
                  setHoverNet((current) =>
                    (current?.wireUuids.join(',') ?? '') === key
                      ? current
                      : highlight.wireUuids.length > 0
                        ? highlight
                        : null,
                  );
                }
                if (panRef.current) {
                  setView((current) => ({
                    ...current,
                    x: panRef.current!.viewX + event.clientX - panRef.current!.x,
                    y: panRef.current!.viewY + event.clientY - panRef.current!.y,
                  }));
                }
                if (dragRef.current) {
                  const drag = dragRef.current;
                  const dx = point[0] - drag.start[0];
                  const dy = point[1] - drag.start[1];
                  if (dx !== 0 || dy !== 0) {
                    drag.moved = true;
                    setSchematic(dragSelection(drag.origin, drag.uuids, dx, dy).schematic);
                  }
                }
              }}
              onPointerDown={(event) => {
                if (event.pointerType === 'touch' && !preferences.touchEnabled) return;
                pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                if (pointersRef.current.size === 2) {
                  const [a, b] = [...pointersRef.current.values()];
                  pinchRef.current = {
                    distance: Math.hypot(a!.x - b!.x, a!.y - b!.y),
                    scale: view.scale,
                    x: (a!.x + b!.x) / 2,
                    y: (a!.y + b!.y) / 2,
                  };
                  dragRef.current = null;
                  panRef.current = null;
                  return;
                }
                const point = toSheet(event);
                if (event.button === 1 || spaceHeld) {
                  event.preventDefault();
                  panRef.current = {
                    x: event.clientX,
                    y: event.clientY,
                    viewX: view.x,
                    viewY: view.y,
                  };
                  return;
                }
                if (placing) {
                  const keepPlacing = placeSymbol(placing, point[0], point[1]);
                  if (!event.shiftKey && !keepPlacing) setPlacing(null);
                  return;
                }
                if (tool === 'wire' || tool === 'bus') {
                  const snapped = snapEndpoint(schematicRef.current, point)?.point ?? point;
                  if (!wireStart) setWireStart(snapped);
                  else {
                    const result = addWire(
                      schematicRef.current,
                      routeWire(wireStart, snapped, routeMode),
                      { kind: tool === 'bus' ? 'bus' : 'wire' },
                    );
                    commitSchematic(tool === 'bus' ? 'Draw bus' : 'Draw wire', result.schematic);
                    setWireStart(event.shiftKey ? snapped : null);
                  }
                  return;
                }
                if (tool === 'junction' || tool === 'no-connect') {
                  const snapped = snapEndpoint(schematicRef.current, point)?.point ?? point;
                  commitSchematic(
                    tool === 'junction' ? 'Toggle junction' : 'Toggle no-connect',
                    tool === 'junction'
                      ? toggleJunction(schematicRef.current, snapped).schematic
                      : toggleNoConnect(schematicRef.current, snapped).schematic,
                  );
                  return;
                }
                if (tool === 'label') {
                  setInlineEdit({ kind: 'label', x: point[0], y: point[1], text: '' });
                  return;
                }
                const hit = hitSymbol(point[0], point[1]);
                if (tool === 'delete') {
                  if (hit) {
                    commitSchematic(
                      `Delete ${hit.reference}`,
                      deleteSelection(schematicRef.current, [hit.uuid]),
                    );
                    selectIds([], null);
                  }
                  return;
                }
                if (hit && event.shiftKey) {
                  const ids = selectedIds.includes(hit.uuid)
                    ? selectedIds.filter((id) => id !== hit.uuid)
                    : [...selectedIds, hit.uuid];
                  selectIds(ids, hit.uuid);
                  return;
                }
                if (!hit) {
                  setBoxDrag({ start: point, current: point });
                  if (!event.shiftKey) selectIds([], null);
                  return;
                }
                const dragIds = selectedIds.includes(hit.uuid) ? selectedIds : [hit.uuid];
                selectIds(dragIds, hit.uuid);
                dragRef.current = {
                  uuids: dragIds,
                  start: point,
                  origin: schematicRef.current,
                  moved: false,
                };
              }}
              onPointerUp={(event) => {
                pointersRef.current.delete(event.pointerId);
                if (pointersRef.current.size < 2) pinchRef.current = null;
                if (boxDrag) {
                  const [x1, y1] = boxDrag.start;
                  const [x2, y2] = boxDrag.current;
                  if (Math.abs(x2 - x1) > 0.5 || Math.abs(y2 - y1) > 0.5) {
                    const ids = boxSelect(
                      schematicRef.current,
                      { minX: x1, minY: y1, maxX: x2, maxY: y2 },
                      x2 >= x1 ? 'contain' : 'intersect',
                      selectionFilter,
                    );
                    selectIds(
                      event.shiftKey ? [...new Set([...selectedIds, ...ids])] : ids,
                      ids[0] ?? selected,
                    );
                  }
                  setBoxDrag(null);
                }
                if (dragRef.current?.moved) {
                  const moved = schematicRef.current;
                  setHistory((current) =>
                    current.steps[current.index]?.schematic === moved
                      ? current
                      : pushHistory(current, 'Drag selection', moved),
                  );
                }
                dragRef.current = null;
                panRef.current = null;
              }}
              onPointerCancel={(event) => {
                pointersRef.current.delete(event.pointerId);
                pinchRef.current = null;
                dragRef.current = null;
                panRef.current = null;
              }}
              onDoubleClick={(event) => {
                const point = toSheet(event);
                const sheetHit = schematic.sheets.find(
                  (sheet) =>
                    point[0] >= sheet.x &&
                    point[0] <= sheet.x + sheet.width &&
                    point[1] >= sheet.y &&
                    point[1] <= sheet.y + sheet.height,
                );
                if (sheetHit) {
                  enterSheet(sheetHit.uuid);
                  return;
                }
                const hit = hitSymbol(point[0], point[1]);
                if (!hit) return;
                setInlineEdit({ kind: 'value', uuid: hit.uuid, text: hit.value });
              }}
            />
            {schematic.symbols.length === 0 && schematic.sheets.length === 0 && (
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
                    try {
                      commitSchematic(
                        `Add label ${text}`,
                        placeLabel(schematicRef.current, {
                          text,
                          x: inlineEdit.x,
                          y: inlineEdit.y,
                          kind: labelKind,
                          ...(labelKind === 'label' ? {} : { shape: labelShape }),
                          autoplace: true,
                        }).schematic,
                      );
                    } catch {
                      setAnnouncement(`Invalid label syntax: ${text}`);
                    }
                  }
                  if (inlineEdit.kind === 'value') {
                    commitSchematic('Edit value', {
                      ...schematicRef.current,
                      symbols: schematicRef.current.symbols.map((symbol) =>
                        symbol.uuid === inlineEdit.uuid ? { ...symbol, value: text } : symbol,
                      ),
                    });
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
            <div
              className="pointer-events-none absolute bottom-2 left-2 rounded-md border bg-popover/90 px-2 py-1 font-mono text-xs"
              role="status"
            >
              {(() => {
                const readout = coordinateReadout(
                  { x: cursor[0], y: cursor[1] },
                  { x: relativeOrigin[0], y: relativeOrigin[1] },
                );
                const fmt = (value: number) =>
                  formatMeasurement(value, preferences.unit, i18n.language, preferences.decimals);
                return `${t('pcbCanvas.absolute')} ${fmt(readout.absolute.x)}, ${fmt(readout.absolute.y)} · ${t('pcbCanvas.relative')} ${fmt(readout.relative.x)}, ${fmt(readout.relative.y)} · ${t('pcbCanvas.zoom', { percent: Math.round(zoomPercent(view)) })}`;
              })()}
            </div>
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
