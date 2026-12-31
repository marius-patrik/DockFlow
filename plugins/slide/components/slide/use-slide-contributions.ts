import { toast } from '@dockflow/lib/components/ui/toast';
import { useOmnibarContribution } from '@dockflow/lib/omnibar';
import { selectAllShapeIds } from '@dockflow/lib/select-all-shape-ids';
import { selectObjectIds } from '@dockflow/lib/select-object-ids';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { useToolbarFocus } from '@dockflow/lib/toolbar-focus';
import { deleteSlides } from '@dockflow/plugin-slide/functions/delete-slides';
import { duplicateShape } from '@dockflow/plugin-slide/functions/duplicate-shape';
import { makeChartShape } from '@dockflow/plugin-slide/functions/make-chart-shape';
import { makeTableShape } from '@dockflow/plugin-slide/functions/make-table-shape';
import { resetSlideToLayout } from '@dockflow/plugin-slide/functions/reset-slide-to-layout';
import {
  BarChart3,
  Bold,
  Circle,
  ClipboardPaste,
  Copy,
  Diamond,
  Download,
  EyeOff,
  Italic,
  LayoutGrid,
  Minus,
  Paintbrush,
  Play,
  Plus,
  Presentation,
  Redo2,
  Save,
  Scissors,
  Square,
  Star,
  Table,
  Trash2,
  Triangle,
  Type,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  captureFormat,
  PASTE_MODES,
  type PasteMode,
  type SlideClipboardPayload,
  type SlideFormatPaint,
  shapesPayload,
  shapeToSvgPicture,
} from '../../functions/slide-clipboard';

import { SLIDE_LAYOUTS } from '../../functions/slide-layouts';
import type { Slide, SlideDeck, SlideLayout, SlideShape } from '../../functions/slide-model';

import { SLIDE_TEMPLATES } from '../../functions/slide-templates';
import { pasteModeLabel } from './SlideClipboardPane';

export interface SlideContributionsParams {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  selected: SlideShape | null;
  dirty: boolean;
  sorter: boolean;
  showGrid: boolean;
  presentations: { id: number; name: string }[];
  openDeck: (id: number) => Promise<void>;
  mutate: (next: SlideDeck, recordHistory?: boolean) => void;
  mutateSlide: (fn: (s: Slide) => Slide) => void;
  mutateShape: (id: string, patch: Partial<SlideShape>) => void;
  setSelectedId: (id: string | null) => void;
  setSlideIndex: (index: number) => void;
  setSorter: (value: boolean) => void;
  setShowGrid: (value: boolean) => void;
  addSlide: (layout?: SlideLayout) => void;
  insertKind: (kind: SlideShape['kind']) => void;
  addShape: (shape: SlideShape) => void;
  save: () => Promise<void>;
  undo: () => void;
  redo: () => void;
  startPresent: (fromBeginning: boolean) => void;
  doExport: () => Promise<void>;
  newPresentation: () => void;
  newFromTemplate: (templateId: string) => void;
  saveCopy: () => void;
  importPptx: () => void;
  repeatLabel: string;
  repeatLast: () => void;
  selectShapes: (ids: string[]) => void;
  copySelection: () => void;
  cutSelection: () => void;
  pasteFromHistory: () => void;
  pasteSpecial: (mode: PasteMode) => void;
  copyPayload: (payload: SlideClipboardPayload) => void;
  clipboardOpen: boolean;
  setClipboardOpen: (open: boolean) => void;
  painter: { paint: SlideFormatPaint; locked: boolean } | null;
  setPainter: (painter: { paint: SlideFormatPaint; locked: boolean } | null) => void;
}

/**
 * Omnibar, focused-shape and global-toolbar contributions for the Slide
 * panel (ADR-0026): tools live in the titlebar, not in a panel header.
 */
export function useSlideContributions(params: SlideContributionsParams) {
  const { t } = useTranslation();
  const {
    deck,
    slide,
    slideIndex,
    selected,
    dirty,
    sorter,
    showGrid,
    presentations,
    openDeck,
    mutate,
    mutateSlide,
    mutateShape,
    setSelectedId,
    setSlideIndex,
    setSorter,
    setShowGrid,
    addSlide,
    insertKind,
    addShape,
    save,
    undo,
    redo,
    startPresent,
    doExport,
    newPresentation,
    newFromTemplate,
    saveCopy,
    importPptx,
    repeatLabel,
    repeatLast,
    selectShapes,
    copySelection,
    cutSelection,
    pasteFromHistory,
    pasteSpecial,
    copyPayload,
    clipboardOpen,
    setClipboardOpen,
    painter,
    setPainter,
  } = params;
  useOmnibarContribution('slide', {
    placeholder: t('slide.search', { defaultValue: 'Search presentations…' }),
    modeLabel: t('slide.title', { defaultValue: 'Slide' }),
    icon: Presentation,
    suggestions: (query) =>
      presentations
        .filter((d) => d.name.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 12)
        .map((d) => ({
          id: `presentation:${d.id}`,
          label: d.name,
          icon: Presentation,
          onSelect: () => void openDeck(d.id),
        })),
  });

  useToolbarFocus(
    selected
      ? {
          panelId: 'slide',
          key: selected.id,
          type: 'slide-shape',
          label: selected.name || selected.kind,
          actions: [
            {
              id: 'slide.shape.bold',
              label: 'Bold',
              icon: Bold,
              checked: selected.bold,
              onSelect: () => mutateShape(selected.id, { bold: !selected.bold }),
            },
            {
              id: 'slide.shape.italic',
              label: 'Italic',
              icon: Italic,
              checked: selected.italic,
              onSelect: () => mutateShape(selected.id, { italic: !selected.italic }),
            },
            {
              id: 'slide.shape.underline',
              label: 'Underline',
              icon: Underline,
              checked: selected.underline,
              onSelect: () => mutateShape(selected.id, { underline: !selected.underline }),
            },
            {
              id: 'slide.shape.duplicate',
              label: 'Duplicate shape',
              icon: Copy,
              onSelect: () => {
                const copy = duplicateShape(selected);
                mutateSlide((s) => ({ ...s, shapes: [...s.shapes, copy] }));
                setSelectedId(copy.id);
              },
            },
            {
              id: 'slide.shape.copy',
              label: 'Copy shape',
              icon: Copy,
              shortcut: '⌘C',
              onSelect: copySelection,
            },
            {
              id: 'slide.shape.cut',
              label: 'Cut shape',
              icon: Scissors,
              shortcut: '⌘X',
              onSelect: cutSelection,
            },
            {
              id: 'slide.shape.copy-picture',
              label: 'Copy as picture',
              icon: ClipboardPaste,
              onSelect: () => {
                const picture = shapeToSvgPicture(selected);
                copyPayload(shapesPayload([picture], deck.theme));
                toast.add({ title: 'Picture copied — paste it anywhere in the deck' });
              },
            },
            {
              id: 'slide.shape.format-painter',
              label: painter?.locked ? 'Format Painter (locked)' : 'Format Painter',
              icon: Paintbrush,
              checked: Boolean(painter),
              onSelect: () =>
                setPainter(painter ? null : { paint: captureFormat(selected), locked: false }),
            },
            {
              id: 'slide.shape.delete',
              label: 'Delete shape',
              icon: Trash2,
              destructive: true,
              onSelect: () => {
                mutateSlide((s) => ({
                  ...s,
                  shapes: s.shapes.filter((sh) => sh.id !== selected.id),
                }));
                setSelectedId(null);
              },
            },
          ],
        }
      : null,
  );

  useToolbarContributions('slide', {
    menus: {
      file: [
        {
          id: 'slide.new',
          label: 'New presentation',
          icon: Plus,
          onSelect: newPresentation,
        },
        {
          id: 'slide.new-from-template',
          label: 'New from template',
          icon: LayoutGrid,
          submenu: SLIDE_TEMPLATES.map((template) => ({
            id: `slide.template.${template.id}`,
            label: `${template.category}: ${template.label}`,
            onSelect: () => newFromTemplate(template.id),
          })),
        },
        {
          id: 'slide.save-copy',
          label: 'Save a copy',
          icon: Copy,
          onSelect: saveCopy,
        },
        {
          id: 'slide.import',
          label: 'Import .pptx…',
          icon: Upload,
          onSelect: importPptx,
        },
        {
          id: 'slide.export',
          label: 'Export .pptx',
          icon: Download,
          onSelect: () => void doExport(),
        },
        {
          id: 'file.save',
          label: 'Save presentation',
          icon: Save,
          shortcut: '⌘S',
          onSelect: () => void save(),
        },
      ],
      edit: [
        { id: 'edit.undo', label: 'Undo', icon: Undo2, shortcut: '⌘Z', onSelect: undo },
        { id: 'edit.redo', label: 'Redo', icon: Redo2, shortcut: '⌘⇧Z', onSelect: redo },
        {
          id: 'edit.repeat',
          label: repeatLabel ? `Repeat ${repeatLabel}` : 'Repeat',
          shortcut: 'F4',
          onSelect: repeatLast,
        },
        {
          id: 'edit.find',
          label: 'Find…',
          shortcut: '⌘F',
          separatorBefore: true,
          onSelect: () => document.getElementById('slide-find-input')?.focus(),
        },
        {
          id: 'edit.replace',
          label: 'Replace…',
          shortcut: '⌘H',
          onSelect: () => document.getElementById('slide-replace-input')?.focus(),
        },
        {
          id: 'edit.select-all',
          label: 'Select All',
          shortcut: '⌘A',
          onSelect: () => selectShapes(selectAllShapeIds(slide)),
        },
        {
          id: 'edit.select-objects',
          label: 'Select Objects',
          onSelect: () => selectShapes(selectObjectIds(slide)),
        },
        {
          id: 'slide.cut',
          label: selected ? 'Cut shape' : 'Cut slide(s)',
          icon: Scissors,
          shortcut: '⌘X',
          separatorBefore: true,
          onSelect: cutSelection,
        },
        {
          id: 'slide.copy',
          label: selected ? 'Copy shape' : 'Copy slide(s)',
          icon: Copy,
          shortcut: '⌘C',
          onSelect: copySelection,
        },
        {
          id: 'slide.paste',
          label: 'Paste',
          icon: ClipboardPaste,
          shortcut: '⌘V',
          onSelect: pasteFromHistory,
        },
        {
          id: 'slide.paste-special',
          label: 'Paste Special',
          icon: ClipboardPaste,
          submenu: PASTE_MODES.map((mode) => ({
            id: `slide.paste-special.${mode}`,
            label: pasteModeLabel(mode),
            onSelect: () => pasteSpecial(mode),
          })),
        },
        {
          id: 'slide.clipboard-pane',
          label: 'Clipboard pane',
          icon: ClipboardPaste,
          checked: clipboardOpen,
          onSelect: () => setClipboardOpen(!clipboardOpen),
        },
        {
          id: 'slide.format-painter',
          label: 'Format Painter',
          icon: Paintbrush,
          checked: Boolean(painter),
          onSelect: () => {
            if (painter) setPainter(null);
            else if (selected) setPainter({ paint: captureFormat(selected), locked: false });
            else toast.add({ title: 'Select a shape to copy its formatting' });
          },
        },
      ],
      view: [
        {
          id: 'slide.sorter',
          label: 'Slide sorter',
          icon: LayoutGrid,
          checked: sorter,
          onSelect: () => setSorter(!sorter),
        },
        {
          id: 'slide.grid',
          label: 'Gridlines',
          checked: showGrid,
          onSelect: () => setShowGrid(!showGrid),
        },
      ],
      panel: {
        label: t('slide.title', { defaultValue: 'Slide' }),
        items: [
          {
            id: 'slide.add-slide',
            label: 'New slide',
            icon: Plus,
            shortcut: '⌘M',
            submenu: SLIDE_LAYOUTS.map((layout) => ({
              id: `slide.add-slide.${layout.id}`,
              label: layout.label,
              onSelect: () => addSlide(layout.id),
            })),
          },
          {
            id: 'slide.add-text',
            label: 'Add text box',
            icon: Type,
            onSelect: () => insertKind('text'),
          },
          {
            id: 'slide.add-rect',
            label: 'Add rectangle',
            icon: Square,
            onSelect: () => insertKind('rect'),
          },
          {
            id: 'slide.add-ellipse',
            label: 'Add ellipse',
            icon: Circle,
            onSelect: () => insertKind('ellipse'),
          },
          {
            id: 'slide.add-triangle',
            label: 'Add triangle',
            icon: Triangle,
            onSelect: () => insertKind('triangle'),
          },
          {
            id: 'slide.add-diamond',
            label: 'Add diamond',
            icon: Diamond,
            onSelect: () => insertKind('diamond'),
          },
          {
            id: 'slide.add-star',
            label: 'Add star',
            icon: Star,
            onSelect: () => insertKind('star'),
          },
          {
            id: 'slide.add-line',
            label: 'Add line',
            icon: Minus,
            onSelect: () => insertKind('line'),
          },
          {
            id: 'slide.add-table',
            label: 'Insert table',
            icon: Table,
            onSelect: () => addShape(makeTableShape()),
          },
          {
            id: 'slide.add-chart',
            label: 'Insert chart',
            icon: BarChart3,
            onSelect: () => addShape(makeChartShape()),
          },
          {
            id: 'slide.reset-slide',
            label: 'Reset slide',
            icon: LayoutGrid,
            separatorBefore: true,
            onSelect: () => mutateSlide((s) => resetSlideToLayout(s, deck)),
          },
          {
            id: 'slide.delete-slide',
            label: 'Delete slide',
            icon: Trash2,
            destructive: true,
            onSelect: () => {
              mutate(deleteSlides(deck, [slideIndex]));
              setSlideIndex(Math.max(0, slideIndex - 1));
              setSelectedId(null);
            },
          },
          {
            id: 'slide.hide-slide',
            label: slide.hidden ? 'Unhide slide' : 'Hide slide',
            icon: EyeOff,
            separatorBefore: true,
            onSelect: () => mutateSlide((s) => ({ ...s, hidden: !s.hidden })),
          },
          {
            id: 'slide.present-current',
            label: 'Present from current slide',
            icon: Play,
            onSelect: () => startPresent(false),
          },
          {
            id: 'slide.present',
            label: 'Present from beginning',
            icon: Play,
            onSelect: () => startPresent(true),
          },
        ],
      },
    },
    actions: [
      { id: 'slide.add-slide', label: 'Add slide', icon: Plus, onSelect: () => addSlide() },
      { id: 'slide.present', label: 'Present', icon: Play, onSelect: () => startPresent(true) },
      {
        id: 'slide.export',
        label: 'Export .pptx',
        icon: Download,
        onSelect: () => void doExport(),
      },
    ],
    status: [
      {
        id: 'slide.status',
        label: `${slideIndex + 1} / ${deck.slides.length}${slide.hidden ? ' (hidden)' : ''}${dirty ? ' • unsaved' : ''}`,
      },
    ],
  });
}
