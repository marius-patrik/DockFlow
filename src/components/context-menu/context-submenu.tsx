import type { ReactNode } from 'react';
import {
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';

/** One grouped submenu in the global context menu. */
export function contextSubmenu(label: string, icon: ReactNode, items: ReactNode) {
  return (
    <DropdownMenuSub key={label}>
      <DropdownMenuSubTrigger>
        {icon} {label}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-max min-w-60 max-w-(--available-width) max-h-[min(70vh,var(--available-height))] overflow-y-auto">
        {items}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
