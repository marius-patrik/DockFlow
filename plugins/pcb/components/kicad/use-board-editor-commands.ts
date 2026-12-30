import { useToolbarContributions } from '@dockflow/lib/toolbar';
import {
  Cable,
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
import type { BoardEditorState } from '@/components/kicad/use-board-editor-state';
import { drcReport } from '@/lib/kicad/board-drc';
import { serializeStackup } from '@/lib/kicad/board-setup';
import { formatMeasurement } from '@/lib/kicad/customisation';
import { plotDrill, positionFile, preflight } from '@/lib/kicad/manufacturing';
import { useToolbarContributions } from '@/lib/toolbar';
import { drcReport } from '../../functions/board-drc';
import { serializeStackup } from '../../functions/board-setup';
import { formatMeasurement } from '../../functions/customisation';
import {
  fabricationBundle,
  plotDrill,
  positionFile,
  preflight,
} from '../../functions/manufacturing';
import type { BoardEditorState } from './use-board-editor-state';

export function useBoardEditorCommands(state: BoardEditorState) {
  const {
    board,
    onUpdateFromSchematic,
    preferences,
    tool,
    setTool,
    activeLayer,
    setActiveLayer,
    selected,
    cursor,
    fileRef,
    setup,
    nest,
    drc,
    selectedFootprint,
    rotateSelected,
    flipSelected,
    deleteSelected,
    exportFile,
    exportFabrication,
    downloadFiles,
    copper,
  } = state;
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
          onSelect: () => void exportFile(),
        },
        {
          id: 'kicad.output-fabrication',
          label: 'Fabrication outputs (Gerber + drill + position)',
          icon: Download,
          onSelect: () => void exportFabrication(),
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
      { id: 'kicad.board-layer', label: activeLayer },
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
}
