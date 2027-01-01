import { getToolbarFocus } from '@/lib/get-toolbar-focus';
import { mergeFocusedActions } from '@/lib/merge-focused-actions';
import { type MergedContributions, registrations } from './toolbar';

export function mergedFor(activePanelId: string | null): MergedContributions {
  const merged: MergedContributions = {
    menus: { file: [], edit: [], view: [], panel: null },
    actions: [],
    context: [],
    status: [],
    focus: null,
  };
  if (!activePanelId) return merged;
  for (const registration of registrations.values()) {
    if (!registration.panelIds.includes(activePanelId)) continue;
    const { menus, actions, context, status } = registration.contributions;
    if (menus?.file) merged.menus.file.push(...menus.file);
    if (menus?.edit) merged.menus.edit.push(...menus.edit);
    if (menus?.view) merged.menus.view.push(...menus.view);
    if (menus?.panel) {
      if (merged.menus.panel?.label === menus.panel.label) {
        merged.menus.panel.items.push(...menus.panel.items);
      } else if (!merged.menus.panel) {
        merged.menus.panel = { label: menus.panel.label, items: [...menus.panel.items] };
      } else {
        // Different panel-menu label from a sub-component: append as submenu.
        merged.menus.panel.items.push({
          id: `panel-menu-${menus.panel.label}`,
          label: menus.panel.label,
          submenu: menus.panel.items,
        });
      }
    }
    if (actions) merged.actions.push(...actions);
    if (context) merged.context.push(...context);
    if (status) merged.status.push(...status);
  }
  // Focused-target layer: actions for the thing focused inside this
  // panel render ahead of the panel's own (.agents/requirements/global-toolbar.md).
  const focus = getToolbarFocus();
  if (focus && focus.panelId === activePanelId) {
    merged.focus = { key: focus.key, type: focus.type, label: focus.label };
    merged.actions = mergeFocusedActions(focus.actions, merged.actions);
  }
  return merged;
}
