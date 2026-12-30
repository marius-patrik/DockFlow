import {
  Copy,
  Download,
  Maximize,
  Plus,
  SquarePen,
  Workflow,
} from '@dockflow/lib/components/AnimatedIcon';
import { useOmnibarContribution } from '@dockflow/lib/omnibar';
import type { SaveState } from '@dockflow/lib/save-state/next-save-state';
import { confirmDestructiveEnabled } from '@dockflow/lib/settings';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import {
  DIAGRAM_STYLE_PRESETS,
  generateMermaid,
  VISUAL_TEMPLATES,
} from '@dockflow/plugin-diagram/functions/diagram-model';
import { MERMAID_TEMPLATES } from '@dockflow/plugin-diagram/functions/mermaid-lang';
import {
  Code2,
  FilePlus2,
  ImageDown,
  LayoutTemplate,
  MessageSquare,
  Minus,
  Palette,
  Shapes,
  Trash2,
} from 'lucide-react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Download, Maximize, Plus, SquarePen, Workflow } from '@/components/AnimatedIcon';
import { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
import { DIAGRAM_STYLE_PRESETS, generateMermaid, VISUAL_TEMPLATES } from '@/lib/diagram-model';
import { MERMAID_TEMPLATES } from '@/lib/mermaid-lang';
import type { SaveState } from '@/lib/save-state/next-save-state';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import type { DiagramItem as DiagramItemType } from './diagram-item';
import { BLANK_DIAGRAM_CODE } from './diagram-storage';
import { presetLabelKey } from './preset-label-key';

export interface FlowContributionsOptions {
  diagrams: DiagramItemType[];
  current: DiagramItemType | null;
  saveState: SaveState;
  setVersionHistoryOpen: Dispatch<SetStateAction<boolean>>;
  effectiveMode: 'visual' | 'code';
  session: unknown;
  visualFlushRef: RefObject<(() => void) | null>;
  setCurrentKey: Dispatch<SetStateAction<string | null>>;
  persistLocal: (next: DiagramItemType[], key: string | null) => void;
  switchMode: (next: 'visual' | 'code') => void;
  setMode: (next: 'visual' | 'code') => void;
  createDiagram: (name: string, code: string) => void;
  deleteDiagram: (item: DiagramItemType) => Promise<void>;
  setRenameTarget: Dispatch<SetStateAction<DiagramItemType | null>>;
  setRenameValue: Dispatch<SetStateAction<string>>;
  setDeleteTarget: Dispatch<SetStateAction<DiagramItemType | null>>;
  setView: Dispatch<SetStateAction<{ x: number; y: number; scale: number }>>;
  copyCode: () => void;
  exportSvg: () => Promise<void>;
  exportPng: () => Promise<void>;
  openTemplateGallery: () => void;
  openComments: () => void;
  commentCount: number;
  isFlowchart: boolean;
  defaultStylePreset: string;
  applyStylePreset: (presetId: string) => void;
}

/** Omnibar search + global-toolbar/menus/status for the Diagram panel
 * (no library pane / in-panel tools: everything registers here). */
export function useFlowContributions(options: FlowContributionsOptions) {
  const { t } = useTranslation();
  const {
    diagrams,
    current,
    saveState,
    setVersionHistoryOpen,
    effectiveMode,
    session,
    visualFlushRef,
    setCurrentKey,
    persistLocal,
    switchMode,
    setMode,
    createDiagram,
    deleteDiagram,
    setRenameTarget,
    setRenameValue,
    setDeleteTarget,
    setView,
    copyCode,
    exportSvg,
    exportPng,
    openTemplateGallery,
    openComments,
    commentCount,
    isFlowchart,
    defaultStylePreset,
    applyStylePreset,
  } = options;
  const openDiagram = (key: string) => {
    visualFlushRef.current?.();
    setCurrentKey(key);
    persistLocal(diagrams, key);
  };
  useOmnibarContribution('flow', {
    placeholder: t('omnibar.flowPlaceholder', { defaultValue: 'Search diagrams…' }),
    modeLabel: t('diagram'),
    icon: Workflow,
    emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No diagrams match' }),
    suggestions: (query) => {
      const needle = query.trim().toLowerCase();
      return diagrams
        .filter(
          (diagram) =>
            !needle ||
            diagram.name.toLowerCase().includes(needle) ||
            diagram.code.toLowerCase().includes(needle),
        )
        .slice(0, 12)
        .map((diagram) => ({
          id: `diagram:${diagram.key}`,
          label: diagram.name,
          description: diagram.key === current?.key ? 'Open now' : undefined,
          icon: Workflow,
          group: t('diagrams'),
          onSelect: () => openDiagram(diagram.key),
        }));
    },
    onSubmit: (value) => {
      const needle = value.trim().toLowerCase();
      const match = diagrams.find((diagram) => diagram.name.toLowerCase().includes(needle));
      if (match) openDiagram(match.key);
    },
  });

  // No library pane / in-panel tools: everything registers in the toolbar.
  useToolbarContributions('flow', {
    menus: {
      panel: {
        label: t('diagram'),
        items: [
          {
            id: 'diagram.mode-visual',
            label: 'Visual editor',
            icon: Shapes,
            checked: effectiveMode === 'visual',
            onSelect: () => switchMode('visual'),
          },
          {
            id: 'diagram.mode-code',
            label: 'Code editor',
            icon: Code2,
            checked: effectiveMode === 'code',
            onSelect: () => switchMode('code'),
          },
          {
            id: 'mermaid.diagrams',
            separatorBefore: true,
            label: 'Diagrams',
            submenu:
              diagrams.length > 0
                ? diagrams.map((diagram) => ({
                    id: `mermaid.diagram.${diagram.key}`,
                    label: diagram.name,
                    checked: diagram.key === current?.key,
                    onSelect: () => {
                      visualFlushRef.current?.();
                      setCurrentKey(diagram.key);
                      persistLocal(diagrams, diagram.key);
                    },
                  }))
                : [{ id: 'mermaid.diagrams.empty', label: 'No diagrams', disabled: true }],
          },
          {
            id: 'mermaid.new',
            label: 'New diagram',
            icon: FilePlus2,
            submenu: [
              {
                id: 'diagram.template-gallery',
                label: t('diagramPanel.templateGallery'),
                icon: LayoutTemplate,
                onSelect: openTemplateGallery,
              },
              {
                id: 'mermaid.new.blank',
                label: 'Blank flowchart',
                onSelect: () => {
                  createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE);
                  setMode('visual');
                },
              },
              ...VISUAL_TEMPLATES.filter((template) => template.model.nodes.length > 0).map(
                (template) => ({
                  id: `diagram.template.${template.name}`,
                  label: `${template.name} (visual)`,
                  description: `${template.model.nodes.length} nodes · ${template.model.edges.length} edges · ${template.model.direction}`,
                  onSelect: () => {
                    createDiagram(template.name, generateMermaid(template.model));
                    setMode('visual');
                  },
                }),
              ),
              ...MERMAID_TEMPLATES.map((template) => ({
                id: `mermaid.template.${template.name}`,
                label: template.name,
                onSelect: () => createDiagram(template.name, template.code),
              })),
            ],
          },
          {
            id: 'mermaid.duplicate',
            label: 'Duplicate diagram',
            icon: Copy,
            disabled: !current,
            onSelect: () => current && createDiagram(`${current.name} copy`, current.code),
          },
          {
            id: 'diagram.style-preset',
            label: t('diagramPanel.stylePreset'),
            icon: Palette,
            disabled: !current || !isFlowchart,
            submenu: DIAGRAM_STYLE_PRESETS.map((preset) => ({
              id: `diagram.style-preset.${preset.id}`,
              label: t(presetLabelKey(preset.id)),
              description:
                preset.id === defaultStylePreset ? t('diagramPanel.presetIsDefault') : undefined,
              onSelect: () => applyStylePreset(preset.id),
            })),
          },
          {
            id: 'diagram.comments',
            label: `${t('diagramPanel.comments')} (${commentCount})`,
            icon: MessageSquare,
            disabled: !current || !isFlowchart,
            onSelect: openComments,
          },
          {
            id: 'mermaid.rename',
            label: 'Rename diagram…',
            icon: SquarePen,
            disabled: !current,
            onSelect: () => {
              if (!current) return;
              setRenameTarget(current);
              setRenameValue(current.name);
            },
          },
          {
            id: 'mermaid.version-history',
            label: t('dataLoss.versionHistory'),
            disabled: !current,
            separatorBefore: true,
            onSelect: () => setVersionHistoryOpen(true),
          },
          {
            id: 'mermaid.delete',
            label: 'Delete diagram',
            icon: Trash2,
            destructive: true,
            disabled: !current,
            onSelect: () => {
              if (!current) return;
              if (confirmDestructiveEnabled()) setDeleteTarget(current);
              else void deleteDiagram(current);
            },
          },
          {
            id: 'mermaid.copy-code',
            label: 'Copy diagram code',
            icon: Copy,
            disabled: !current,
            separatorBefore: true,
            onSelect: copyCode,
          },
          {
            id: 'mermaid.export-svg',
            label: 'Export as SVG',
            icon: Download,
            disabled: !current,
            onSelect: () => void exportSvg(),
          },
          {
            id: 'mermaid.export-png',
            label: 'Export as PNG',
            icon: ImageDown,
            disabled: !current,
            onSelect: () => void exportPng(),
          },
          {
            id: 'mermaid.zoom-in',
            label: 'Zoom in',
            icon: Plus,
            separatorBefore: true,
            onSelect: () => setView((v) => ({ ...v, scale: Math.min(8, v.scale * 1.2) })),
          },
          {
            id: 'mermaid.zoom-out',
            label: 'Zoom out',
            icon: Minus,
            onSelect: () => setView((v) => ({ ...v, scale: Math.max(0.1, v.scale / 1.2) })),
          },
          {
            id: 'mermaid.zoom-fit',
            label: 'Fit / reset view',
            icon: Maximize,
            onSelect: () => setView({ x: 0, y: 0, scale: 1 }),
          },
        ],
      },
    },
    actions: [
      {
        id: 'diagram.mode-toggle',
        label: effectiveMode === 'visual' ? 'Edit code' : 'Visual editor',
        icon: effectiveMode === 'visual' ? Code2 : Shapes,
        onSelect: () => switchMode(effectiveMode === 'visual' ? 'code' : 'visual'),
      },
      {
        id: 'mermaid.new.blank',
        label: 'New diagram',
        icon: FilePlus2,
        onSelect: () => createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE),
      },
      {
        id: 'mermaid.export-svg',
        label: 'Export as SVG',
        icon: Download,
        disabled: !current,
        onSelect: () => void exportSvg(),
      },
      {
        id: 'mermaid.export-png',
        label: 'Export as PNG',
        icon: ImageDown,
        disabled: !current,
        onSelect: () => void exportPng(),
      },
    ],
    context: [
      {
        id: 'mermaid.new.blank',
        label: 'New diagram',
        icon: FilePlus2,
        onSelect: () => createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE),
      },
      {
        id: 'mermaid.export-svg',
        label: 'Export as SVG',
        icon: Download,
        disabled: !current,
        onSelect: () => void exportSvg(),
      },
      {
        id: 'mermaid.copy-code',
        label: 'Copy diagram code',
        icon: Copy,
        disabled: !current,
        onSelect: copyCode,
      },
    ],
    status: [
      {
        id: 'mermaid.current',
        label: current
          ? `${current.name} · ${effectiveMode} · ${t(
              saveState === 'saved'
                ? 'dataLoss.saveStateSaved'
                : saveState === 'saving'
                  ? 'dataLoss.saveStateSaving'
                  : saveState === 'error'
                    ? 'dataLoss.saveStateError'
                    : 'dataLoss.saveStateUnsaved',
            )}${session ? '' : ' · browser only'}`
          : 'No diagram',
      },
    ],
  });
}
