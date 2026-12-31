import { mergeProps } from '@base-ui/react/merge-props';
import {
  Children,
  cloneElement,
  type HTMLAttributes,
  isValidElement,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode,
} from 'react';
import { ShortcutChips } from '@/components/ShortcutChips';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { resolveTooltipCopy } from '@/lib/microcopy/resolve-tooltip-copy';
import { useSetting } from '@/lib/use-setting';

/**
 * Custom tooltip wrapper (no native title= tooltips).
 *
 * - <Tip content="Save" shortcut="⌘S"><Button/></Tip> wraps any element.
 * - `consequence` adds what happens when the action runs, for
 *   destructive or surprising actions (UX checklist §4).
 * - A tooltip never repeats the control's visible label verbatim:
 *   when `content` is exactly the text the child already shows, only
 *   the shortcut/consequence remain, and with neither no tooltip
 *   renders (`resolveTooltipCopy`). Icon-only controls keep theirs.
 * Styling/delay come from the shadcn Tooltip + appearance settings
 * (tooltipsEnabled, tooltipDelay via TooltipProvider in App).
 *
 * Tip is a transparent wrapper, never a prop sink: when another
 * trigger (collapsible, menu, popover) renders Tip as its target,
 * the props it injects — onClick, aria-expanded, aria-controls —
 * are merged onto the wrapped element, handlers composed. Dropping
 * them silently kills the trigger (Explorer folder rows stopped
 * expanding when their hover-preview Tip swallowed the collapsible
 * trigger's click, issue #1829). Same contract as the lib copy in
 * packages/lib/src/components/Tip.tsx.
 */
export interface TooltipOptions {
  content?: ReactNode;
  shortcut?: string | undefined;
  consequence?: string | undefined;
  side?: 'top' | 'right' | 'bottom' | 'left';
  /**
   * Show the tooltip even when it repeats the visible label. Only
   * for clipped text (TruncatedText), where the full label is not
   * actually readable on the surface.
   */
  repeatVisibleLabel?: boolean;
}

/** Visible text inside the wrapped control; aria-labels do not count. */
function visibleText(node: ReactNode): string {
  let text = '';
  Children.forEach(node, (child) => {
    if (typeof child === 'string' || typeof child === 'number') {
      text += `${child} `;
    } else if (isValidElement(child)) {
      const props = child.props as { children?: ReactNode; text?: unknown };
      // Components that take their visible label as a `text` prop
      // (TruncatedText) show that text, not their children.
      if (typeof props.text === 'string') text += `${props.text} `;
      text += visibleText(props.children);
    }
  });
  return text.trim();
}

export function Tip({
  content,
  shortcut,
  consequence,
  side = 'bottom',
  repeatVisibleLabel = false,
  children,
  ...triggerProps
}: PropsWithChildren<TooltipOptions & Omit<HTMLAttributes<HTMLElement>, 'content'>>) {
  const enabled = useSetting<boolean>('appearance.tooltipsEnabled');
  const child = isValidElement(children)
    ? cloneElement(
        children as ReactElement,
        mergeProps(children.props as HTMLAttributes<HTMLElement>, triggerProps),
      )
    : children;
  if (enabled === false || !isValidElement(children)) {
    return <>{child}</>;
  }
  const copy =
    typeof content === 'string' || content == null
      ? resolveTooltipCopy({
          action: typeof content === 'string' ? content : undefined,
          visibleLabel: repeatVisibleLabel ? undefined : visibleText(children),
          shortcut,
          consequence,
        })
      : null;
  if (typeof content === 'string' || content == null) {
    if (!copy) return <>{child}</>;
    return (
      <Tooltip>
        <TooltipTrigger render={child as ReactElement} />
        <TooltipContent side={side} className="flex max-w-64 flex-col gap-0.5">
          {copy.action || copy.shortcut ? (
            <span className="flex items-center gap-2">
              {copy.action ? <span className="whitespace-pre-line">{copy.action}</span> : null}
              {copy.shortcut ? <ShortcutChips label={copy.shortcut} /> : null}
            </span>
          ) : null}
          {copy.consequence ? (
            <span className="text-xs whitespace-pre-line opacity-75">{copy.consequence}</span>
          ) : null}
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger render={child as ReactElement} />
      <TooltipContent side={side} className="flex items-center gap-2">
        <span className="whitespace-pre-line">{content}</span>
        {shortcut ? <ShortcutChips label={shortcut} /> : null}
      </TooltipContent>
    </Tooltip>
  );
}
