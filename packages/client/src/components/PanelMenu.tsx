import type { ReactNode } from 'react';
import { useState } from 'react';
import { Check } from '@/components/AnimatedIcon';
import {
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { filterTabsByQuery } from '@dockflow/lib/panel-ux/filter-tabs-by-query';

/**
 * The one canonical panel menu (verdict group B): the tab list
 * (all-tabs overflow) and the panel picker (new-tab "+", empty
 * edge-area hint) are the same function — pick a panel from a
 * searchable list — so both derive from this single definition:
 * same content width, same search field, same section/row rendering
 * (icon at the shared icon token, truncated label, active check).
 * Callers supply sections of items and own only their trigger and
 * what selecting an item means. Row geometry/colours come from the
 * menu theme variables via DropdownMenuItem; nothing is hardcoded
 * per surface.
 */
export interface PanelMenuItem {
  id: string;
  title: string;
  icon?: ReactNode;
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface PanelMenuSection {
  label: string;
  items: PanelMenuItem[];
}

/** Canonical menu width, shared by every derived surface. */
export const PANEL_MENU_CONTENT_CLASS = 'w-64';

function PanelMenuSectionView({ section }: { section: PanelMenuSection }) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{section.label}</DropdownMenuLabel>
      {section.items.map((item) => (
        <DropdownMenuItem
          key={item.id}
          disabled={item.disabled}
          aria-current={item.active || undefined}
          onClick={item.onSelect}
        >
          {item.icon}
          <span className="min-w-0 flex-1 truncate">{item.title}</span>
          {item.active ? (
            <Check className="size-(--icon-size-sm) shrink-0" aria-hidden="true" />
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

/**
 * Canonical menu content: optional search field filtering every
 * section by title/id, sections separated, one empty row when the
 * search matches nothing. Render inside a DropdownMenu; the caller
 * provides the trigger.
 */
export function PanelMenuContent({
  sections,
  align = 'end',
  searchPlaceholder,
  emptyLabel,
}: {
  sections: PanelMenuSection[];
  align?: 'start' | 'center' | 'end';
  /** When set, the menu is searchable with this placeholder/label. */
  searchPlaceholder?: string;
  emptyLabel?: string;
}) {
  const [query, setQuery] = useState('');
  const visible = sections
    .map((section) => ({ ...section, items: filterTabsByQuery(section.items, query) }))
    .filter((section) => section.items.length > 0);
  return (
    <DropdownMenuContent align={align} className={PANEL_MENU_CONTENT_CLASS}>
      {searchPlaceholder ? (
        <div className="p-1">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.stopPropagation()}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-7 text-xs"
          />
        </div>
      ) : null}
      {visible.length === 0 && emptyLabel ? (
        <DropdownMenuGroup>
          <DropdownMenuItem disabled>{emptyLabel}</DropdownMenuItem>
        </DropdownMenuGroup>
      ) : (
        visible.map((section, index) => (
          <div key={section.label}>
            {index > 0 ? <DropdownMenuSeparator /> : null}
            <PanelMenuSectionView section={section} />
          </div>
        ))
      )}
    </DropdownMenuContent>
  );
}
