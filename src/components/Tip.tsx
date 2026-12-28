import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { ShortcutChips } from '@/components/ShortcutChips';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSetting } from '@/lib/settings';

/**
 * Custom tooltip wrapper (no native title= tooltips).
 *
 * - <Tip content="Save" shortcut="⌘S"><Button/></Tip> wraps any element.
 * Styling/delay come from the shadcn Tooltip + appearance settings
 * (tooltipsEnabled, tooltipDelay via TooltipProvider in App).
 */
export interface TooltipOptions {
  content?: ReactNode;
  shortcut?: string | undefined;
  side?: 'top' | 'right' | 'bottom' | 'left';
}

export function Tip({
  content,
  shortcut,
  side = 'bottom',
  children,
}: TooltipOptions & { children: ReactNode }) {
  const enabled = useSetting<boolean>('appearance.tooltipsEnabled');
  if (enabled === false || content == null || content === '' || !isValidElement(children)) {
    return <>{children}</>;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={children as ReactElement} />
      <TooltipContent side={side} className="flex items-center gap-2">
        <span className="whitespace-pre-line">{content}</span>
        {shortcut ? <ShortcutChips label={shortcut} /> : null}
      </TooltipContent>
    </Tooltip>
  );
}
