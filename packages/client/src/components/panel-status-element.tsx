import { Check } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import { parseHiddenStatusItems } from '@/lib/parse-hidden-status-items';
import { resolveStatusItemDetail } from '@/lib/resolve-status-item-detail';
import type { ShellRegionId } from '@/lib/shell-layout';
import { statusItemShedClass } from '@/lib/status-item-shed-class';
import type { ToolbarStatusItem } from '@/lib/toolbar';
import { useActiveToolbarContributions } from '@/lib/use-active-toolbar-contributions';
import { useSetting } from '@/lib/use-setting';
import { visibleStatusItems } from '@/lib/visible-status-items';
import type { StatusElementProps } from './status-elements';
import { statusButtonClass } from './status-elements-status-button-class';

function PanelStatusItem({ item, region }: { item: ToolbarStatusItem; region: ShellRegionId }) {
  // §11 shedding: below the standard breakpoint a contributed item with
  // an icon goes icon-only (the tooltip + aria-label keep its name);
  // label-only items keep their text — it is the whole signal. The
  // priority shed class additionally hides low-priority items whole.
  const shedLabel = region === 'statusbar' && item.icon;
  const shed = statusItemShedClass(item.priority, region);
  const label = (
    <>
      {item.icon ? <item.icon className="size-3.5 shrink-0" /> : null}
      <span className={shedLabel ? 'max-standard:hidden' : undefined}>{item.label}</span>
    </>
  );
  if (item.menu && item.menu.length > 0) {
    return (
      <DropdownMenu>
        <Tip content={item.tooltip ?? item.label}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={item.label}
                className={`${statusButtonClass(region)} ${shed}`}
              />
            }
          >
            {label}
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent
          side={region === 'statusbar' ? 'top' : 'bottom'}
          align="end"
          className="max-h-[min(70vh,var(--available-height))] overflow-y-auto"
        >
          {item.menu.map((entry) => (
            <div key={entry.id}>
              {entry.separatorBefore ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem disabled={entry.disabled} onClick={entry.onSelect}>
                <span className="flex w-4 shrink-0 items-center justify-center">
                  {entry.checked ? <Check className="size-3.5" /> : null}
                </span>
                {entry.label}
              </DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  const detail = resolveStatusItemDetail(item);
  if (detail) {
    return (
      <Popover>
        <Tip content={item.tooltip ?? item.label}>
          <PopoverTrigger
            render={
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={item.label}
                className={`${statusButtonClass(region)} ${shed}`}
              />
            }
          >
            {label}
          </PopoverTrigger>
        </Tip>
        <PopoverContent side={region === 'statusbar' ? 'top' : 'bottom'} align="end">
          <PopoverHeader>
            <PopoverTitle>{detail.title}</PopoverTitle>
            {detail.description ? (
              <PopoverDescription>{detail.description}</PopoverDescription>
            ) : null}
          </PopoverHeader>
          {detail.rows.length > 0 ? (
            <dl className="grid gap-1">
              {detail.rows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd className="min-w-0 truncate font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {item.onSelect ? (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={item.onSelect}
              className="self-start rounded-md border border-border px-2 py-1 text-xs font-medium hover:bg-accent"
            >
              {item.tooltip ?? item.label}
            </Button>
          ) : null}
        </PopoverContent>
      </Popover>
    );
  }
  if (item.onSelect) {
    return (
      <Tip content={item.tooltip ?? item.label}>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={item.label}
          onClick={item.onSelect}
          className={`${statusButtonClass(region)} ${shed}`}
        >
          {label}
        </Button>
      </Tip>
    );
  }
  return (
    <span
      className={`flex items-center gap-(--tab-spacing) px-(--statusbar-item-padding-x) ${shed}`}
    >
      {label}
    </span>
  );
}

/** Status items contributed by the active panel, minus hidden toggles. */
export function PanelStatusElement({ region }: StatusElementProps) {
  const contributions = useActiveToolbarContributions();
  const hidden = parseHiddenStatusItems(useSetting<unknown>('general.hiddenStatusItems'));
  const items = visibleStatusItems(contributions.status, hidden);
  if (items.length === 0) return null;
  return (
    <div
      className={`flex text-xs whitespace-nowrap ${
        region === 'sidebar'
          ? 'flex-col gap-(--shell-spacing) px-(--tab-spacing) py-(--shell-spacing)'
          : 'items-center'
      }`}
    >
      {items.map((item) => (
        <PanelStatusItem key={item.id} item={item} region={region} />
      ))}
    </div>
  );
}
