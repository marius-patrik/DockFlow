import {
  AppWindow,
  Columns2,
  ExternalLink,
  Link2,
  Lock,
  PictureInPicture2,
  Rows2,
} from 'lucide-react';
import { Copy, FolderOpen, X } from '@/components/AnimatedIcon';
import { toast } from '@/components/ui/toast';
import { bindingLabel } from '@/lib/binding-label';
import { writeClipboardText } from '@/lib/clipboard';
import type { ContextTarget } from '@/lib/context-target';
import { buildPanelDeepLink } from '@/lib/deep-links/build-panel-deep-link';
import { copyDeepLink } from '@/lib/deep-links/copy-deep-link';
import { isLinkablePanelId } from '@/lib/deep-links/is-linkable-panel-id';
import { bindingLabel } from '@/lib/keybindings';
import {
  activatePanelById,
  closeOtherPanels,
  closePanelById,
  closePanelsToRight,
  closeSavedPanels,
  floatPanelById,
  keepEditorTabOpen,
  openPanel,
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
      // Copy-link affordance (PLAN rows 23/26): registered panels mint
      // a current-host ui.openPanel link in either spelling; editor
      // tabs and unknown ids offer no copy action (they keep Copy path).
      ...(isLinkablePanelId(id)
        ? [
            {
              id: 'tab.copy-link',
              label: i18n.t('deepLink.copyLink'),
              icon: Link2,
              submenu: [
                {
                  id: 'tab.copy-link.https',
                  label: i18n.t('deepLink.copyHttpsLink'),
                  onSelect: () => {
                    const link = buildPanelDeepLink(id, window.location.origin);
                    if (link)
                      void writeClipboardText(link, { source: i18n.t('deepLink.copyLink') });
                  },
                },
                {
                  id: 'tab.copy-link.scheme',
                  label: i18n.t('deepLink.copySchemeLink'),
                  onSelect: () =>
                    void copyDeepLink(
                      'ui.openPanel',
                      { panelId: id },
                      { form: 'scheme', source: i18n.t('deepLink.copyLink') },
                    ).catch((error: unknown) =>
                      toast.error(
                        i18n.t('deepLink.refused', {
                          reason: error instanceof Error ? error.message : String(error),
                        }),
                      ),
                    ),
                },
              ],
            },
          ]
        : []),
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
      // Editor paths are workspace-relative everywhere in the client
      // (the absolute root never leaves the server), so Copy path and
      // Copy relative path both copy the stored path — same as the
      // Explorer's file.copy-path. No faked absolute path.
      ...(editorPath
        ? [
            {
              id: 'tab.copy-path',
              label: 'Copy path',
              icon: Copy,
              separatorBefore: true,
              onSelect: () => void writeClipboardText(editorPath, { source: 'File path' }),
            },
            {
              id: 'tab.copy-relative-path',
              label: 'Copy relative path',
              icon: Copy,
              onSelect: () => void writeClipboardText(editorPath, { source: 'File path' }),
            },
            {
              id: 'tab.reveal-in-explorer',
              label: 'Reveal in Explorer',
              icon: FolderOpen,
              onSelect: () => {
                useAppStore.getState().requestExplorerReveal(editorPath);
                openPanel('files');
              },
            },
          ]
        : []),
      {
        id: 'tab.close',
        label: 'Close',
        icon: X,
        separatorBefore: Boolean(editorPath),
        onSelect: () => closePanelById(id),
      },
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
      {
        id: 'tab.close-saved',
        label: 'Close saved',
        onSelect: () => closeSavedPanels(id),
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
