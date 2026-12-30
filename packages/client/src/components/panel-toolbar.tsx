import { resolveEditorActionsLocation } from '@dockflow/plugin-preferences/functions/resolve-editor-actions-location';
import { contextualHelpTopic } from '@/lib/help/contextual-help';
import { isShellElementVisible } from '@/lib/shell-layout';
import type { ToolbarAction } from '@/lib/toolbar';
import { useSetting } from '@/lib/use-setting';
import { useToolbarContributionsFor } from '@/lib/use-toolbar-contributions-for';
import { useAppStore } from '@/store/app-store';
import { ToolbarRow } from './GlobalToolbar-toolbar-row';

/**
 * Per-panel toolbar fallback: rendered at the top of every panel when
 * the global toolbar element is not visible (hidden titlebar / not
 * placed), or always/never per general.panelToolbar. Menus the hidden
 * menubar would have carried (File/Edit/View/panel) become dropdown
 * buttons ahead of the panel's actions, so nothing is unreachable.
 */
export function PanelToolbar({ panelId }: { panelId: string }) {
  const mode = useSetting<string>('general.panelToolbar');
  const actionsLocation = resolveEditorActionsLocation(
    useSetting('workbench.editor.editorActionsLocation'),
  );
  const globalVisible = useAppStore((state) =>
    isShellElementVisible(state.shellLayout, 'toolbar-actions'),
  );
  const contributions = useToolbarContributionsFor(panelId);
  if (mode === 'never' || actionsLocation !== 'default') return null;
  if (mode !== 'always' && globalVisible) return null;
  const menus: ToolbarAction[] = (
    [
      ['File', contributions.menus.file],
      ['Edit', contributions.menus.edit],
      ['View', contributions.menus.view],
      ...(contributions.menus.panel
        ? [[contributions.menus.panel.label, contributions.menus.panel.items] as const]
        : []),
    ] as [string, ToolbarAction[]][]
  )
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({
      id: `panel-toolbar-menu-${label.toLowerCase()}`,
      label,
      submenu: items,
    }));
  if (
    menus.length === 0 &&
    contributions.actions.length === 0 &&
    !contributions.focus &&
    !contextualHelpTopic(panelId)
  ) {
    return null;
  }
  return (
    <div
      data-panel-toolbar={panelId}
      className="flex shrink-0 items-center overflow-hidden border-b px-(--panel-toolbar-padding)"
      style={{
        height: 'var(--panel-toolbar-height)',
        background: 'var(--panel-toolbar-background)',
        color: 'var(--panel-toolbar-foreground)',
        borderColor: 'var(--panel-toolbar-border)',
      }}
    >
      <ToolbarRow
        contributions={contributions}
        region="panel"
        extraActions={menus}
        helpPanelId={panelId}
      />
    </div>
  );
}
