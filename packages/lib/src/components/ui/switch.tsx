'use client';

import { Switch as SwitchPrimitive } from '@base-ui/react/switch';
import { cn } from 'cn';

/**
 * Canonical switch geometry, derived once from the adjustable theme
 * variables (--switch-width / --switch-height / --switch-thumb-size):
 *
 *   inset  = (height - thumb) / 2      (same gap on every side)
 *   travel = width - thumb - 2*inset   (checked gap == unchecked gap)
 *
 * Previously the thumb had no inset and a fixed calc(100%-2px) travel,
 * so it sat flush against the inner edge at both ends while the
 * vertical gap was (18.4px-16px)/2 = 1.2px: no switch was concentric,
 * and changing any --switch-* variable broke alignment further. The
 * sm size scales all three variables by 0.75, so the same derivation
 * holds; RTL mirrors the travel. The 1px transparent border is part
 * of the track box, hence margin-inline-start = inset - 1px, with no
 * lower clamp: at sm the inset is 0.9px, so the margin is -0.1px and
 * the thumb still starts exactly inset from the track edge. Clamping
 * the margin at 0 left sm with 1.0px/0.8px horizontal gaps against a
 * 0.9px vertical gap — flush/off-centre again (#1863).
 */
function Switch({
  className,
  size = 'default',
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: 'sm' | 'default';
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        'peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-[background-color,border-color,box-shadow] duration-(--motion-duration-fast) outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-(length:--ring-width) aria-invalid:ring-destructive/20 [--_switch-width:var(--switch-width)] [--_switch-height:var(--switch-height)] [--_switch-thumb:var(--switch-thumb-size)] data-[size=sm]:[--_switch-width:calc(var(--switch-width)*0.75)] data-[size=sm]:[--_switch-height:calc(var(--switch-height)*0.75)] data-[size=sm]:[--_switch-thumb:calc(var(--switch-thumb-size)*0.75)] [--_switch-inset:max(0px,calc((var(--_switch-height)-var(--_switch-thumb))/2))] h-(--_switch-height) w-(--_switch-width) dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:bg-primary data-unchecked:bg-input dark:data-unchecked:bg-input/80 data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-(--_switch-thumb) rounded-full bg-background ring-0 transition-transform [margin-inline-start:calc(var(--_switch-inset)-1px)] data-checked:translate-x-[max(0px,calc(var(--_switch-width)-var(--_switch-thumb)-2*var(--_switch-inset)))] rtl:data-checked:-translate-x-[max(0px,calc(var(--_switch-width)-var(--_switch-thumb)-2*var(--_switch-inset)))] dark:data-checked:bg-primary-foreground data-unchecked:translate-x-0 dark:data-unchecked:bg-foreground"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
