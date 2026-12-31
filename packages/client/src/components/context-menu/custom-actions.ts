import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import type { ContextMenuConfig } from '@/lib/context-menu-config';
import type { ContextTarget } from '@/lib/context-target';
import { fillContextTemplate } from '@/lib/fill-context-template';
import { openFileInEditor, openPanel, PANEL_IDS, type PanelId } from '@/lib/layout';
import { runActiveToolbarAction } from '@/lib/run-active-toolbar-action';
import { runCommandById } from '@/lib/run-command-by-id';
import type { ToolbarAction } from '@/lib/toolbar';

/** Custom actions from the customization layer, executed against the
 * clicked target (templates filled from its payload). */
export function buildCustomActions(
  targetInfo: ContextTarget | undefined,
  menuConfig: ContextMenuConfig,
): ToolbarAction[] {
  // Custom actions from the customization layer, executed against the
  // clicked target (templates filled from its payload).
  const runCustomAction = async (kind: string, value: string, confirm?: boolean) => {
    const filled = fillContextTemplate(value, targetInfo?.payload ?? {}, targetInfo?.label);
    if (
      confirm &&
      !(await requestConfirm({
        title: i18n.t('confirmDialog.runCustomTitle', { action: filled }),
        actionLabel: i18n.t('confirmDialog.runCustom'),
      }))
    )
      return;
    switch (kind) {
      case 'command':
        if (!runCommandById(filled) && !runActiveToolbarAction(filled)) {
          toast.add({ title: 'Unknown command', description: filled });
        }
        break;
      case 'panel':
        if ((PANEL_IDS as readonly string[]).includes(filled)) openPanel(filled as PanelId);
        else toast.add({ title: 'Unknown panel', description: filled });
        break;
      case 'file':
        openFileInEditor(filled);
        break;
      case 'url': {
        let url: URL | null = null;
        try {
          url = new URL(filled);
        } catch (error) {
          ignoreCaughtError(
            'parse custom context action URL',
            error,
            'an unparseable action URL is blocked with a toast',
          );
          url = null;
        }
        if (url && ['http:', 'https:', 'mailto:'].includes(url.protocol)) {
          window.open(url.href, '_blank', 'noreferrer');
        } else {
          toast.add({ title: 'Blocked URL', description: filled });
        }
        break;
      }
      case 'shell':
        openPanel('terminal');
        window.dispatchEvent(
          new CustomEvent('dockflow:terminal-run', { detail: { command: filled } }),
        );
        break;
    }
  };
  return targetInfo
    ? menuConfig.customActions
        .filter(
          (action) =>
            !action.targets ||
            action.targets.length === 0 ||
            action.targets.includes('*') ||
            action.targets.includes(targetInfo.type),
        )
        .map((action) => ({
          id: `custom:${action.id}`,
          label: action.label,
          group: action.group,
          onSelect: () => void runCustomAction(action.kind, action.value, action.confirm),
        }))
    : [];
}
