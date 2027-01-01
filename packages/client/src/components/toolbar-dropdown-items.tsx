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
import type { ToolbarAction } from '@/lib/toolbar';
import { actionAriaLabel } from './toolbar-items-action-aria-label';
import { ActionLabel } from './toolbar-items-action-label';

/** Render registered toolbar actions as DropdownMenu items (context menu). */
export function ToolbarDropdownItems({ items }: { items: ToolbarAction[] }) {
  return (
    <>
      {items.map((item) => (
        <Fragment key={item.id}>
          {item.separatorBefore ? <DropdownMenuSeparator /> : null}
          {item.submenu && item.submenu.length > 0 ? (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={item.disabled} aria-label={actionAriaLabel(item)}>
                {item.icon ? <item.icon /> : null}
                <ActionLabel item={item} />
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-(--available-height) overflow-y-auto">
                <ToolbarDropdownItems items={item.submenu} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ) : item.checked !== undefined ? (
            <DropdownMenuCheckboxItem
              checked={item.checked}
              disabled={item.disabled}
              aria-label={actionAriaLabel(item)}
              onCheckedChange={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              <ActionLabel item={item} />
              {item.shortcut ? <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut> : null}
            </DropdownMenuCheckboxItem>
          ) : (
            <DropdownMenuItem
              disabled={item.disabled}
              aria-label={actionAriaLabel(item)}
              variant={item.destructive ? 'destructive' : 'default'}
              onClick={() => item.onSelect?.()}
            >
              {item.icon ? <item.icon /> : null}
              <ActionLabel item={item} />
              {item.shortcut ? <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut> : null}
            </DropdownMenuItem>
          )}
        </Fragment>
      ))}
    </>
  );
}
