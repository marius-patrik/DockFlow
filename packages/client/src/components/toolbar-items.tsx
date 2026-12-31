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
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { resolveActionShortcutHint } from '@/lib/menu/resolve-action-shortcut-hint';
import type { ToolbarAction } from '@/lib/toolbar';

/** Label plus the disabled reason, when the action explains itself. */
function ActionLabel({ item }: { item: ToolbarAction }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.disabled && item.disabledReason ? (
        <span className="max-w-44 truncate text-xs text-muted-foreground">
          {item.disabledReason}
        </span>
      ) : null}
    </>
  );
}

function MenubarHint({ item }: { item: ToolbarAction }) {
  const hint = resolveActionShortcutHint(item, bindingLabel);
  return hint ? <MenubarShortcut>{hint}</MenubarShortcut> : null;
}

function DropdownHint({ item }: { item: ToolbarAction }) {
  const hint = resolveActionShortcutHint(item, bindingLabel);
  return hint ? <DropdownMenuShortcut>{hint}</DropdownMenuShortcut> : null;
}

function actionAriaLabel(item: ToolbarAction): string | undefined {
  return item.disabled && item.disabledReason ? `${item.label}. ${item.disabledReason}` : undefined;
}

/** Render registered toolbar actions as TitleBar (Menubar) items. */
export function ToolbarMenubarItems({ items }: { items: ToolbarAction[] }) {
  // Hints follow the live binding (rebind/platform), not only the
  // contributor's static shortcut — one resolver for every surface.
  useKeybindingsVersion();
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
              <MenubarSubContent className="max-h-[min(70vh,var(--available-height))] overflow-y-auto">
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
              <MenubarHint item={item} />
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
              <MenubarHint item={item} />
            </MenubarItem>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** Render registered toolbar actions as DropdownMenu items (context menu). */
export function ToolbarDropdownItems({ items }: { items: ToolbarAction[] }) {
  useKeybindingsVersion();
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
              <DropdownMenuSubContent className="max-h-[min(70vh,var(--available-height))] overflow-y-auto">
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
              <DropdownHint item={item} />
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
              <DropdownHint item={item} />
            </DropdownMenuItem>
          )}
        </Fragment>
      ))}
    </>
  );
}
