import { Sparkles } from '@/components/AnimatedIcon';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { openPanel } from '@/lib/layout';

/**
 * Appearance item inside the account dropdown. Appearance owns every
 * appearance setting; without this entry (and the default pin) the
 * panel was reachable only by deep link / omnibar search — with the
 * default layout's sidebar collapsed completely there was no visible
 * way in.
 */
export function AccountAppearanceItem() {
  return (
    <DropdownMenuItem onClick={() => openPanel('appearance')}>
      <Sparkles className="size-4 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">Appearance</span>
    </DropdownMenuItem>
  );
}
