import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import type { BrowserIconButtonProps } from './icons';

/** Icon button; the AnimatedIcon wrapper animates on button hover/focus. */
export function BrowserIconButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  active,
  className,
  children,
}: BrowserIconButtonProps) {
  return (
    <Tip content={label}>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={`size-7 shrink-0 ${active ? 'bg-(--shell-accent) text-(--shell-accent-foreground)' : ''} ${className ?? ''}`}
      >
        <Icon className="size-4" />
        {children}
      </Button>
    </Tip>
  );
}
