import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { expandAppearance } from '../functions/illustrator/evaluate';
import {
  makeClippingMask,
  makeOpacityMask,
  releaseClippingMask,
} from '../functions/illustrator/masks';
import {
  buildEffectMenuItem,
  buildEnvelopeBlendRepeatMenuItems,
} from '@/components/illustrator/effects-menus';
import { buildVectorMenuItems } from '@/components/illustrator/vector-menus';
import { expandAppearance } from '@/lib/illustrator/evaluate';
import { makeClippingMask } from '@/lib/illustrator/make-clipping-mask';
import { makeOpacityMask } from '@/lib/illustrator/make-opacity-mask';
import { releaseClippingMask } from '@/lib/illustrator/release-clipping-mask';
import { useToolbarContributions } from '@/lib/toolbar';
import type { useIllustratorFileOps } from './illustrator-file-ops';
import { TOOLS } from './illustrator-state';

/** Toolbar/menu contributions registration.
 * Split from IllustratorPanel.tsx (ratchet god-file split); behaviour
 * is unchanged, stages chain via ReturnType. */
export function useIllustratorToolbar(prev: ReturnType<typeof useIllustratorFileOps>) {
  const {
    doc,
    tool,
    setTool,
    backend,
    status,
    setStatus,
    setSidebarTab,
    commit,
    selection,
    applyToSelection,
    transformSelection,
    promptNumber,
    pathfinderOp,
    offsetSelection,
    outlineStrokeSelection,
    lastTransformRef,
    save,
    exportSvgFile,
    importSvgFile,
    recolor,
    swatchMaintenance,
    swapFillStroke,
    undo,
    redo,
    typeServerOp,
  } = prev;
  useToolbarContributions('illustrator', {
    menus: {
      panel: {
        label: 'Vector',
        items: [
          ...buildVectorMenuItems({
            doc,
            commit,
            setStatus,
            save,
            importSvgFile,
            exportSvgFile,
            undo,
            redo,
            recolor,
            swatchMaintenance,
            swapFillStroke,
            pathfinderOp,
            offsetSelection,
            outlineStrokeSelection,
            promptNumber,
            applyToSelection,
            transformSelection,
            lastTransformRef,
          }),
          {
            id: 'illustrator.type-menu',
            label: 'Type',
            submenu: [
              {
                id: 'illustrator.type-panel',
                label: 'Character / Paragraph panel',
                onSelect: () => setSidebarTab('type'),
              },
              {
                id: 'illustrator.type-create-outlines',
                label: 'Create outlines',
                shortcut: 'mod+shift+o',
                onSelect: () => void typeServerOp('create-outlines'),
              },
              {
                id: 'illustrator.type-find-replace',
                label: 'Find and replace…',
                onSelect: () => void typeServerOp('find-replace'),
              },
              {
                id: 'illustrator.type-smart-punctuation',
                label: 'Smart punctuation',
                onSelect: () => void typeServerOp('smart-punctuation'),
              },
              ...(
                [
                  ['upper', 'Change case: UPPER'],
                  ['lower', 'Change case: lower'],
                  ['title', 'Change case: Title Case'],
                  ['sentence', 'Change case: Sentence case'],
                ] as const
              ).map(([op, label]) => ({
                id: `illustrator.type-case-${op}`,
                label,
                onSelect: () => void typeServerOp(op),
              })),
            ],
          },
          {
            id: 'illustrator.object-menu',
            label: 'Object',
            submenu: [
              {
                id: 'illustrator.make-clipping-mask',
                label: 'Make Clipping Mask',
                shortcut: 'mod+7',
                onSelect: () => {
                  if (selection.length >= 2)
                    commit(
                      makeClippingMask(
                        doc,
                        selection.map((n) => n.id),
                      ),
                    );
                },
              },
              {
                id: 'illustrator.release-clipping-mask',
                label: 'Release Clipping Mask',
                onSelect: () => {
                  const group = selection.find((n) => n.kind === 'group' && n.clip);
                  if (group) commit(releaseClippingMask(doc, [group.id]));
                },
              },
              {
                id: 'illustrator.make-opacity-mask',
                label: 'Make Opacity Mask',
                onSelect: () => {
                  if (selection.length >= 2)
                    commit(
                      makeOpacityMask(
                        doc,
                        selection.map((n) => n.id),
                      ),
                    );
                },
              },
              {
                id: 'illustrator.expand-appearance',
                label: 'Expand Appearance',
                onSelect: () => {
                  if (selection.length)
                    commit(
                      expandAppearance(
                        doc,
                        selection.map((n) => n.id),
                      ),
                    );
                },
              },
              {
                id: 'illustrator.brushes-panel',
                label: 'Brushes panel',
                shortcut: 'F5',
                onSelect: () => setSidebarTab('brushes'),
              },
              {
                id: 'illustrator.symbols-panel',
                label: 'Symbols panel',
                shortcut: 'Shift+mod+F11',
                onSelect: () => setSidebarTab('symbols'),
              },
              {
                id: 'illustrator.prepress-panel',
                label: 'Prepress / export panel',
                onSelect: () => setSidebarTab('prepress'),
              },
              {
                id: 'illustrator.transparency-panel',
                label: 'Transparency panel',
                shortcut: 'Shift+mod+F10',
                onSelect: () => setSidebarTab('transparency'),
              },
              ...buildEnvelopeBlendRepeatMenuItems({
                doc,
                selection,
                commit,
                setSidebarTab,
                setStatus,
              }),
            ],
          },
          buildEffectMenuItem({ doc, selection, commit, setSidebarTab, setStatus }),
        ],
      },
    },
    actions: TOOLS.map((t) => ({
      id: `illustrator.tool-${t.id}`,
      label: t.label,
      shortcut: t.shortcut,
      checked: tool === t.id,
      onSelect: () => setTool(t.id),
    })),
    status: [
      {
        id: 'illustrator.status',
        label: `${doc.nodes.length} objects · ${backend}${status ? ` · ${status}` : ''}`,
      },
    ],
  });

  return prev;
}

/** Full Illustrator panel context handed to the view components. */
export type IllustratorCtx = ReturnType<typeof useIllustratorToolbar>;
