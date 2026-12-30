import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

const buttonVariants = cva(
  "group/button inline-flex min-w-0 max-w-full items-center overflow-hidden justify-center rounded-(--button-radius) border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-(--motion-duration-fast) outline-none select-none focus-visible:border-ring focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-(length:--ring-width) aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/80',
        outline:
          'border-border bg-transparent hover:bg-secondary hover:text-foreground aria-expanded:bg-secondary aria-expanded:text-foreground',
        secondary:
          'border-border bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
        ghost:
          'text-muted-foreground hover:bg-secondary hover:text-foreground aria-expanded:bg-secondary aria-expanded:text-foreground',
        destructive:
          'border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40',
        link: 'text-primary underline-offset-4 hover:underline',
        row: 'w-full min-w-0 shrink justify-start whitespace-normal text-start text-muted-foreground hover:bg-secondary hover:text-foreground aria-expanded:bg-secondary aria-expanded:text-foreground',
        // Cards, tiles, canvas and row controls whose form is not button
        // chrome: canonical focus/disabled behaviour, layout from
        // className. Content starts at the left like `row` — a plain
        // full-width row must never centre its label (file names in
        // Explorer/Source Control/search rows); centred tiles opt in
        // with justify-center in className, which wins the merge.
        plain: 'min-w-0 shrink justify-start whitespace-normal text-start',
      },
      shape: {
        default: '',
        pill: 'rounded-full',
      },
      size: {
        default:
          'min-h-8 gap-1.5 px-2.5 py-1 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2',
        xs: "min-h-6 gap-1 px-2 py-0.5 text-xs has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-7 gap-1 px-2.5 py-0.5 text-xs has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'min-h-9 gap-1.5 px-2.5 py-1 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2',
        xl: 'min-h-10 gap-2 px-5 py-1.5 text-sm has-data-[icon=inline-end]:pe-4 has-data-[icon=inline-start]:ps-4',
        icon: 'size-8 shrink-0',
        'icon-xs': "size-6 shrink-0 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-7 shrink-0',
        'icon-lg': 'size-9 shrink-0',
        none: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      shape: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  shape = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      data-shape={shape}
      data-size={size}
      className={cn(buttonVariants({ variant, shape, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
