import { Fragment } from 'react';
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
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

/** Disabled items explain themselves beside the label (UX §2). */
function DisabledReason({ item }: { item: ToolbarAction }) {
  if (!item.disabled || !item.disabledReason) return null;
  return <span className="text-muted-foreground text-xs">— {item.disabledReason}</span>;
}

/** Render registered toolbar actions as TitleBar (Menubar) items. */
export function ToolbarMenubarItems({ items }: { items: ToolbarAction[] }) {
  return (
    <>
      {items.map((item) => (
        <Fragment key={item.id}>
          {item.separatorBefore ? <MenubarSeparator /> : null}
          {item.submenu && item.submenu.length > 0 ? (
            <MenubarSub>
              <MenubarSubTrigger disabled={item.disabled}>
                {item.icon ? <item.icon /> : null}
                {item.label}
                <DisabledReason item={item} />
              </MenubarSubTrigger>
              <MenubarSubContent className="max-h-[70vh] overflow-y-auto">
                <ToolbarMenubarItems items={item.submenu} />
              </MenubarSubContent>
            </MenubarSub>
          ) : item.checked !== undefined ? (
            <MenubarCheckboxItem
              checked={item.checked}
              disabled={item.disabled}
              onCheckedChange={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              {item.label}
              <DisabledReason item={item} />
              {item.shortcut ? <MenubarShortcut>{item.shortcut}</MenubarShortcut> : null}
            </MenubarCheckboxItem>
          ) : (
            <MenubarItem
              disabled={item.disabled}
              variant={item.destructive ? 'destructive' : 'default'}
              onClick={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              {item.label}
              <DisabledReason item={item} />
              {item.shortcut ? <MenubarShortcut>{item.shortcut}</MenubarShortcut> : null}
            </MenubarItem>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** Render registered toolbar actions as DropdownMenu items (context menu). */
export function ToolbarDropdownItems({ items }: { items: ToolbarAction[] }) {
  return (
    <>
      {items.map((item) => (
        <Fragment key={item.id}>
          {item.separatorBefore ? <DropdownMenuSeparator /> : null}
          {item.submenu && item.submenu.length > 0 ? (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={item.disabled}>
                {item.icon ? <item.icon /> : null}
                {item.label}
                <DisabledReason item={item} />
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-[70vh] overflow-y-auto">
                <ToolbarDropdownItems items={item.submenu} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ) : item.checked !== undefined ? (
            <DropdownMenuCheckboxItem
              checked={item.checked}
              disabled={item.disabled}
              onCheckedChange={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              {item.label}
              <DisabledReason item={item} />
              {item.shortcut ? <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut> : null}
            </DropdownMenuCheckboxItem>
          ) : (
            <DropdownMenuItem
              disabled={item.disabled}
              variant={item.destructive ? 'destructive' : 'default'}
              onClick={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              {item.label}
              <DisabledReason item={item} />
              {item.shortcut ? <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut> : null}
            </DropdownMenuItem>
          )}
        </Fragment>
      ))}
    </>
  );
}
