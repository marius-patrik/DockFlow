import { ChevronDown } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { ToolbarDropdownItems } from '@/components/toolbar-dropdown-items';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ToolbarAction } from '@/lib/toolbar';

export function ToolbarButton({
  action,
  showLabel,
}: {
  action: ToolbarAction;
  showLabel: boolean;
}) {
  const pressed = action.checked === true;
  const button = (
    <Button
      variant="ghost"
      size={showLabel ? 'sm' : 'icon'}
      className={`${showLabel ? 'h-7 gap-1.5 px-2 text-xs' : 'size-7'} shrink-0 ${
        action.destructive ? 'text-destructive hover:text-destructive' : ''
      }`}
      disabled={action.disabled}
      aria-label={action.label}
      aria-pressed={action.checked !== undefined ? pressed : undefined}
      data-highlight-active={pressed || undefined}
      onClick={action.submenu?.length ? undefined : () => action.onSelect?.()}
    >
      {action.icon ? <action.icon className="size-4" /> : null}
      {showLabel || !action.icon ? <span className="whitespace-nowrap">{action.label}</span> : null}
      {action.submenu?.length ? <ChevronDown className="size-3 opacity-60" /> : null}
    </Button>
  );
  if (action.submenu?.length) {
    return (
      <DropdownMenu>
        <Tip content={action.label} shortcut={action.shortcut} consequence={action.consequence}>
          <DropdownMenuTrigger render={button} />
        </Tip>
        <DropdownMenuContent align="end" className="max-h-(--available-height) overflow-y-auto">
          <ToolbarDropdownItems items={action.submenu} />
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <Tip content={action.label} shortcut={action.shortcut} consequence={action.consequence}>
      {button}
    </Tip>
  );
}
