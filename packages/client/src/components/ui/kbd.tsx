import { cn } from 'cn';

function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none inline-flex h-(--kbd-height) w-fit min-w-(--kbd-min-width) items-center justify-center gap-1 rounded-(--kbd-radius) border border-(--kbd-border) bg-(--kbd-background) px-(--kbd-padding-x) font-sans text-(length:--kbd-font-size) leading-flat font-(--kbd-font-weight) text-(--kbd-foreground) shadow-(--kbd-shadow) select-none in-data-[slot=tooltip-content]:border-background/25 in-data-[slot=tooltip-content]:bg-background/15 in-data-[slot=tooltip-content]:text-background in-data-[slot=tooltip-content]:shadow-none dark:in-data-[slot=tooltip-content]:bg-background/10 [&_svg:not([class*='size-'])]:size-3",
        className,
      )}
      {...props}
    />
  );
}

function KbdGroup({ className, ...props }: React.ComponentProps<'div'>) {
  // A div, not a nested <kbd>: KbdGroup wraps Kbd children, and rendering
  // kbd-in-kbd duplicated every shortcut badge in the DOM (audit UX 9).
  return (
    <div
      data-slot="kbd-group"
      className={cn('inline-flex items-center gap-(--kbd-gap)', className)}
      {...props}
    />
  );
}

export { Kbd, KbdGroup };
