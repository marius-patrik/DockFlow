import { Eye, Trash2 } from 'lucide-react';
import { Settings } from '@/components/AnimatedIcon';
import { removeShellElementInstance } from '@/components/ShellLayout';
import { toast } from '@/components/ui/toast';
import type { ContextTarget } from '@/lib/context-target';
import { getToolbarContributions } from '@/lib/get-toolbar-contributions';
import { isStatusItemVisible } from '@/lib/is-status-item-visible';
import { openPanel } from '@/lib/layout';
import { requestSettingsField } from '@/lib/palette/settings-field-request';
import { humaniseSettingKey } from '@/lib/settings-search/humanise-setting-key';
import { findShellElementInstance, SHELL_ELEMENT_MAP } from '@/lib/shell-layout';
import { toggleHiddenStatusItem } from '@/lib/toggle-hidden-status-item';
import type { ToolbarAction } from '@/lib/toolbar';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useAppStore } from '@/store/app-store';

/** Configure… / Remove element for any shell element, plus status-bar
 * item visibility toggles when the click landed in the status bar. */
export function buildShellElementActions(
  targetInfo: ContextTarget | undefined,
  hiddenStatusItems: string[],
  setShellEditMode: (enabled: boolean) => void,
): ToolbarAction[] {
  const shellElementInfo = targetInfo?.shellElement;
  const shellElementDef = shellElementInfo
    ? SHELL_ELEMENT_MAP.get(shellElementInfo.elementId)
    : undefined;
  // Right-clicking the status bar: toggle each status item's visibility
  // (shell elements placed in the bar + the active panel's contributed
  // items), persisted in general.hiddenStatusItems per profile.
  const statusItemToggleActions: ToolbarAction[] =
    shellElementInfo?.region === 'statusbar'
      ? [
          {
            id: 'shell.toggle-status-items',
            label: 'Status bar items',
            icon: Eye,
            submenu: [
              ...[
                ...new Map(
                  useAppStore
                    .getState()
                    .shellLayout.regions.statusbar.filter(
                      (instance) =>
                        instance.elementId !== 'spacer' && instance.elementId !== 'separator',
                    )
                    .map((instance) => [instance.elementId, instance] as const),
                ).values(),
              ].map((instance) => ({
                id: `shell.status-item.${instance.elementId}`,
                label: SHELL_ELEMENT_MAP.get(instance.elementId)?.label ?? instance.elementId,
                checked: isStatusItemVisible(hiddenStatusItems, instance.elementId),
                onSelect: () =>
                  updateSettingsValues({
                    'general.hiddenStatusItems': toggleHiddenStatusItem(
                      hiddenStatusItems,
                      instance.elementId,
                    ),
                  }),
              })),
              ...getToolbarContributions(useAppStore.getState().activePanelId).status.map(
                (item, index) => ({
                  id: `shell.status-item.${item.id}`,
                  label: item.label,
                  checked: isStatusItemVisible(hiddenStatusItems, item.id),
                  separatorBefore: index === 0,
                  onSelect: () =>
                    updateSettingsValues({
                      'general.hiddenStatusItems': toggleHiddenStatusItem(
                        hiddenStatusItems,
                        item.id,
                      ),
                    }),
                }),
              ),
            ],
          },
        ]
      : [];
  // Deep link from the surface a setting affects (UX §15): each key the
  // element owns opens Preferences jumped to that exact field.
  const editInPreferencesActions: ToolbarAction[] = shellElementDef?.settingsKeys?.length
    ? [
        {
          id: 'shell.edit-in-preferences',
          label: 'Edit in Preferences',
          icon: Settings,
          submenu: shellElementDef.settingsKeys.map((fieldKey) => ({
            id: `shell.edit-in-preferences.${fieldKey}`,
            label: humaniseSettingKey(fieldKey),
            onSelect: () => {
              openPanel('settings');
              requestSettingsField({ fieldKey });
            },
          })),
        },
      ]
    : [];
  return shellElementInfo
    ? [
        ...statusItemToggleActions,
        ...editInPreferencesActions,
        {
          id: 'shell.configure-element',
          label: `Configure ${shellElementDef?.label ?? shellElementInfo.elementId}…`,
          icon: Settings,
          onSelect: () => {
            const config = useAppStore.getState().shellLayout;
            const found = shellElementInfo.instanceId
              ? { instance: { instanceId: shellElementInfo.instanceId } }
              : findShellElementInstance(config, shellElementInfo.elementId);
            if (found) {
              useAppStore.getState().setSelectedShellInstance(found.instance.instanceId);
            }
            setShellEditMode(true);
          },
        },
        {
          id: 'shell.remove-element',
          label: 'Remove element',
          icon: Trash2,
          separatorBefore: false,
          onSelect: () => {
            if (shellElementInfo.instanceId) {
              removeShellElementInstance(shellElementInfo.instanceId);
            } else if (shellElementInfo.elementId === 'pinned-list') {
              updateSettingsValues({ 'general.pinnedPlacement': 'hidden' });
            } else {
              const found = findShellElementInstance(
                useAppStore.getState().shellLayout,
                shellElementInfo.elementId,
              );
              if (found) removeShellElementInstance(found.instance.instanceId);
            }
            toast.add({
              title: `${shellElementDef?.label ?? 'Element'} removed`,
              description: 'Re-add it from Edit shell layout.',
            });
          },
        },
      ]
    : [];
}
