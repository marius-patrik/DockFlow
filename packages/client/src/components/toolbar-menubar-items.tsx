import { Fragment } from 'react';
import {
  MenubarCheckboxItem,
  MenubarItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
} from '@/components/ui/menubar';
import type { ToolbarAction } from '@/lib/toolbar';
import { actionAriaLabel } from './toolbar-items-action-aria-label';
import { ActionLabel } from './toolbar-items-action-label';

/** Render registered toolbar actions as TitleBar (Menubar) items. */
export function ToolbarMenubarItems({ items }: { items: ToolbarAction[] }) {
  return (
    <>
      {items.map((item) => (
        <Fragment key={item.id}>
          {item.separatorBefore ? <MenubarSeparator /> : null}
          {item.submenu && item.submenu.length > 0 ? (
            <MenubarSub>
              <MenubarSubTrigger disabled={item.disabled} aria-label={actionAriaLabel(item)}>
                {item.icon ? <item.icon /> : null}
                <ActionLabel item={item} />
              </MenubarSubTrigger>
              <MenubarSubContent className="max-h-(--available-height) overflow-y-auto">
                <ToolbarMenubarItems items={item.submenu} />
              </MenubarSubContent>
            </MenubarSub>
          ) : item.checked !== undefined ? (
            <MenubarCheckboxItem
              checked={item.checked}
              disabled={item.disabled}
              aria-label={actionAriaLabel(item)}
              onCheckedChange={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              <ActionLabel item={item} />
              {item.shortcut ? <MenubarShortcut>{item.shortcut}</MenubarShortcut> : null}
            </MenubarCheckboxItem>
          ) : (
            <MenubarItem
              disabled={item.disabled}
              aria-label={actionAriaLabel(item)}
              variant={item.destructive ? 'destructive' : 'default'}
              onClick={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              <ActionLabel item={item} />
              {item.shortcut ? <MenubarShortcut>{item.shortcut}</MenubarShortcut> : null}
            </MenubarItem>
          )}
        </Fragment>
      ))}
    </>
  );
}
