import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSetting } from '@/lib/settings';

/**
 * Custom tooltip system (hook/registry based, no native title= tooltips).
 *
 * - <Tip content="Save" shortcut="⌘S"><Button/></Tip> wraps any element.
 * - registerTooltip(id, content) + <Tip id="file.save"> for shared copy.
 * - useTooltip(content, options) returns props to spread on <Tip>.
 * Styling/delay come from the shadcn Tooltip + appearance settings
 * (tooltipsEnabled, tooltipDelay via TooltipProvider in App).
 */
const registry = new Map<string, { content: ReactNode; shortcut?: string | undefined }>();

export function registerTooltip(id: string, content: ReactNode, shortcut?: string | undefined) {
  registry.set(id, { content, shortcut });
}

export interface TooltipOptions {
  content?: ReactNode;
  id?: string | undefined;
  shortcut?: string | undefined;
  side?: 'top' | 'right' | 'bottom' | 'left';
}

export function useTooltip(content: ReactNode, options: Omit<TooltipOptions, 'content'> = {}) {
  return { content, ...options } satisfies TooltipOptions;
}

export function Tip({
  content,
  id,
  shortcut,
  side = 'bottom',
  children,
}: TooltipOptions & { children: ReactNode }) {
  const enabled = useSetting<boolean>('appearance.tooltipsEnabled');
  const registered = id ? registry.get(id) : undefined;
  const body = content ?? registered?.content;
  const keys = shortcut ?? registered?.shortcut;
  if (enabled === false || body == null || body === '' || !isValidElement(children)) {
    return <>{children}</>;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={children as ReactElement} />
      <TooltipContent side={side}>
        <span>{body}</span>
        {keys ? <Kbd>{keys}</Kbd> : null}
      </TooltipContent>
    </Tooltip>
  );
}
import { ShortcutChips } from '@/components/ShortcutChips';
      <TooltipContent side={side} className="flex items-center gap-2">
        {keys ? <ShortcutChips label={keys} /> : null}
        {keys ? <kbd data-slot="tooltip-kbd">{keys}</kbd> : null}
