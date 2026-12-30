import { ChevronRight } from '@/components/AnimatedIcon';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import { toggleSecondaryPanel, toggleSecondarySidebar } from '@/lib/layout';
import { resolveChevronAction } from '@/lib/shell-sidebar/resolve-chevron-action';
import type { ShellElementProps } from './part-01';
import { CHEVRON_ICONS } from './part-02';

/** Placeable chevron: direction from the element id, action from props
 *  (inspector-editable). Decorative by default (2026-12-28) — a
 *  chevron never collapses the sidebar unless its action is explicitly set. */
export function ChevronElement({ instance, region }: ShellElementProps) {
  const { toggleSidebar } = useSidebar();
  const Icon = CHEVRON_ICONS[instance.elementId as keyof typeof CHEVRON_ICONS] ?? ChevronRight;
  const action = resolveChevronAction(instance.props?.action);
  const label = instance.props?.text;
  if (action === 'none') {
    return (
      <span
        aria-hidden="true"
        className={`pointer-events-none flex h-7 items-center gap-1 px-1.5 text-xs text-muted-foreground ${region === 'sidebar' ? 'w-full justify-start' : ''}`}
      >
        <Icon className="size-4 shrink-0" />
        {label ? <span>{label}</span> : null}
      </span>
    );
  }
  const onClick =
    action === 'toggle-sidebar'
      ? toggleSidebar
      : action === 'toggle-secondary-sidebar'
        ? toggleSecondarySidebar
        : action === 'toggle-secondary-panel'
          ? toggleSecondaryPanel
          : undefined;
  return (
    <Button
      variant="ghost"
      size="sm"
      className={`h-7 gap-1 px-1.5 text-xs ${region === 'sidebar' ? 'w-full justify-start' : ''}`}
      aria-label={label ?? `Chevron ${instance.elementId.replace('chevron-', '')}`}
      onClick={onClick}
    >
      <Icon className="size-4 shrink-0" />
      {label ? <span>{label}</span> : null}
    </Button>
  );
}
