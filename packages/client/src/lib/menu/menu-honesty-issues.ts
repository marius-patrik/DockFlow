import type { ToolbarAction } from '@/lib/toolbar';

export interface MenuHonestyIssue {
  id: string;
  kind: 'disabled-without-reason' | 'enabled-without-action' | 'duplicate-id';
  label: string;
}

/**
 * Honest-menu audit (UX §2, TODO row 37): every menu item either works
 * or explains why it cannot. A disabled item carries a
 * `disabledReason` the renderer shows beside the label; an enabled
 * leaf carries an action; ids stay unique so panel contributions
 * replace globals predictably. Returns every violation, submenus
 * included, in menu order.
 */
export function menuHonestyIssues(items: ToolbarAction[]): MenuHonestyIssue[] {
  const issues: MenuHonestyIssue[] = [];
  const seen = new Set<string>();
  const walk = (list: ToolbarAction[]) => {
    for (const item of list) {
      if (seen.has(item.id)) {
        issues.push({ id: item.id, kind: 'duplicate-id', label: item.label });
      }
      seen.add(item.id);
      const hasSubmenu = Boolean(item.submenu && item.submenu.length > 0);
      if (item.disabled && !item.disabledReason?.trim()) {
        issues.push({ id: item.id, kind: 'disabled-without-reason', label: item.label });
      }
      if (!item.disabled && !hasSubmenu && !item.onSelect) {
        issues.push({ id: item.id, kind: 'enabled-without-action', label: item.label });
      }
      if (hasSubmenu && item.submenu) walk(item.submenu);
    }
  };
  walk(items);
  return issues;
}
