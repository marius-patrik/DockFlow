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
import { useEffect, useMemo, useRef } from 'react';
import { annotateSchematic } from '@/lib/kicad/annotate-schematic';
import { FOOTPRINT_LIBRARY, updateBoardFromSchematic } from '@/lib/kicad/board';
import { bomFile } from '@/lib/kicad/bom-file';
import { coordinateReadout } from '@/lib/kicad/coordinate-readout';
import {
  contextCommandIdsFor,
  formatMeasurement,
  markerAnnouncement,
  mirrorItem,
  nudgeItem,
  PCB_COMMANDS,
  searchPcbOmnibar,
  selectionAnnouncement,
} from '@/lib/kicad/customisation';
import { ercReport } from '@/lib/kicad/erc-report';
import { exportNetlist } from '@/lib/kicad/export-netlist';
import { BUILTIN_TEMPLATES } from '@/lib/kicad/project-templates';
import { emptySchematic, newUuid, nextReference } from '@/lib/kicad/schematic';
import { BUILTIN_SYMBOLS, searchSymbols } from '@/lib/kicad/symbol-library';
import { templateBoard } from '@/lib/kicad/template-board';
import { zoomPercent } from '@/lib/kicad/zoom-percent';
import { registerCommand } from '@/lib/register-command';
import { useContextActions } from '@/lib/use-context-actions';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import type { KicadPanelState } from '@/panels/use-kicad-panel-state';
import { useAppStore } from '@/store/app-store';
import { DEFAULT_GRID } from './use-kicad-panel-state';

export function useKicadPanelCommands(state: KicadPanelState) {
  const {
    t,
    i18n,
    preferences,
    setAnnouncement,
    searchInputRef,
    preferencesRef,
    schematic,
    setBoard,
    subEditor,
    setSubEditor,
    subEditorRef,
    tool,
    setTool,
    setPlacing,
    selected,
    setSelected,
    schematicRef,
    commitSchematic,
    resetSchematic,
    selectIds,
    cursor,
    setInlineEdit,
    view,
    setView,
    relativeOrigin,
    fileRef,
    nets,
    erc,
    selectedSymbol,
    deleteSelected,
    copySelectionToClipboard,
    pasteFromClipboard,
    rotateSelected,
    exportFile,
    downloadArchive,
    downloadText,
  } = state;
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
    fileRef,
    preferencesRef,
    schematicRef,
    searchInputRef,
    setBoard,
    setInlineEdit,
    setSubEditor,
    setTool,
    setView,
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
  }, [preferences.keymapPreset, subEditorRef]);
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
    setAnnouncement,
  ]);
  useEffect(() => {
    if (!preferences.announceMarkers || erc.length === 0) return;
    setAnnouncement(markerAnnouncement(erc, 'ERC', i18n.language));
  }, [erc, i18n.language, preferences.announceMarkers, setAnnouncement]);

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
}
