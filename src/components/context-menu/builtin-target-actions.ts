import { AppWindow, Columns2, ExternalLink, Lock, PictureInPicture2, Rows2 } from 'lucide-react';
import { Copy, X } from '@/components/AnimatedIcon';
import { toast } from '@/components/ui/toast';
import { writeClipboardText } from '@/lib/clipboard';
import type { ContextTarget } from '@/lib/context-target';
import { bindingLabel } from '@/lib/keybindings';
import {
  activatePanelById,
  closeOtherPanels,
  closePanelById,
  closePanelsToRight,
  floatPanelById,
  keepEditorTabOpen,
  reopenClosedEditor,
  togglePinPanelById,
} from '@/lib/layout';
import type { ToolbarAction } from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

/** Built-in actions for tab / link / image targets. */
export function buildBuiltinTargetActions(
  targetInfo: ContextTarget | undefined,
  split: (direction: 'right' | 'below') => void,
): ToolbarAction[] {
  const builtinTargetActions: ToolbarAction[] = [];
  if (targetInfo?.type === 'tab' && targetInfo.panelId) {
    const id = targetInfo.panelId;
    const previewPath = useAppStore.getState().previewFile;
    const isPinned = useAppStore.getState().pinnedPanelIds.includes(id);
    const hasClosed = useAppStore.getState().closedFiles.length > 0;
    const editorPath = id.startsWith('editor:') ? id.slice('editor:'.length) : null;
    const isReadonly = editorPath
      ? useAppStore.getState().readonlyFiles.includes(editorPath)
      : false;
    if (previewPath && id === `editor:${previewPath}`) {
      builtinTargetActions.push({
        id: 'tab.keep-open',
        label: 'Keep Open',
        onSelect: () => keepEditorTabOpen(previewPath),
      });
    }
    builtinTargetActions.push(
      {
        id: 'tab.activate',
        label: 'Open',
        icon: AppWindow,
        onSelect: () => activatePanelById(id),
      },
      {
        id: 'tab.float',
        label: 'Float tab',
        icon: PictureInPicture2,
        shortcut: bindingLabel('view.float') ?? undefined,
        onSelect: () => floatPanelById(id),
      },
      {
        id: 'tab.split-right',
        label: 'Split right',
        icon: Columns2,
        onSelect: () => split('right'),
      },
      {
        id: 'tab.split-below',
        label: 'Split below',
        icon: Rows2,
        onSelect: () => split('below'),
      },
      ...(editorPath
        ? [
            {
              id: 'tab.toggle-readonly',
              label: isReadonly ? 'Make writable' : 'Make readonly',
              icon: Lock,
              onSelect: () => {
                if (useAppStore.getState().toggleReadonlyFile(editorPath) === 'dirty') {
                  toast.add({
                    title: 'Save first',
                    description: 'A file with unsaved changes cannot become readonly.',
                  });
                }
              },
            },
          ]
        : []),
      {
        id: 'tab.pin',
        label: isPinned ? 'Unpin tab' : 'Pin tab',
        onSelect: () => togglePinPanelById(id),
      },
      ...(hasClosed
        ? [
            {
              id: 'tab.reopen-closed',
              label: 'Reopen closed editor',
              shortcut: bindingLabel('window.reopen-closed') ?? undefined,
              onSelect: reopenClosedEditor,
            },
          ]
        : []),
      { id: 'tab.close', label: 'Close', icon: X, onSelect: () => closePanelById(id) },
      {
        id: 'tab.close-others',
        label: 'Close others',
        onSelect: () => closeOtherPanels(id),
      },
      {
        id: 'tab.close-right',
        label: 'Close to the right',
        onSelect: () => closePanelsToRight(id),
      },
    );
  } else if (targetInfo?.type === 'link' && targetInfo.payload.href) {
    const href = targetInfo.payload.href;
    builtinTargetActions.push(
      {
        id: 'link.open',
        label: 'Open link',
        icon: ExternalLink,
        onSelect: () => window.open(href, '_blank', 'noreferrer'),
      },
      {
        id: 'link.copy',
        label: 'Copy link address',
        icon: Copy,
        onSelect: () => void writeClipboardText(href, { source: 'Link' }),
      },
    );
  } else if (targetInfo?.type === 'image' && targetInfo.payload.src) {
    const src = targetInfo.payload.src;
    builtinTargetActions.push(
      {
        id: 'image.open',
        label: 'Open image',
        icon: ExternalLink,
        onSelect: () => window.open(src, '_blank', 'noreferrer'),
      },
      {
        id: 'image.copy-url',
        label: 'Copy image address',
        icon: Copy,
        onSelect: () => void writeClipboardText(src, { source: 'Image' }),
      },
    );
  }
  return builtinTargetActions;
}
