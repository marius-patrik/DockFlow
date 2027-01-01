import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';

export function ExtraButton({
  label,
  tooltipSide,
  buttonSize,
  onClick,
  className,
  children,
}: {
  label: string;
  tooltipSide: 'top' | 'right' | 'bottom' | 'left';
  buttonSize: number | string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tip content={label} side={tooltipSide}>
      <Button
        variant="ghost"
        size={className ? 'default' : 'icon'}
        type="button"
        aria-label={label}
        onClick={onClick}
        className={`flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground ${className ?? ''}`}
        style={
          className
            ? { minWidth: buttonSize, height: buttonSize }
            : ({
                '--square-button-size':
                  typeof buttonSize === 'number' ? `${buttonSize}px` : buttonSize,
              } as React.CSSProperties)
        }
      >
        {children}
      </Button>
    </Tip>
  );
}
