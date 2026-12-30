import type { ShellRegionId } from '@/lib/shell-layout';

export const statusButtonClass = (region: ShellRegionId) =>
  `flex h-full items-center rounded-(--statusbar-item-radius) gap-(--tab-spacing) px-(--statusbar-item-padding-x) text-xs whitespace-nowrap hover:bg-(--statusbar-item-hover-background) hover:text-foreground ${
    region === 'sidebar' ? 'w-full py-1' : ''
  }`;
