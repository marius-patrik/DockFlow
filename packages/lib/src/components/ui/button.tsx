import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

/**
 * Square icon-button geometry (#1903): an icon size is one token,
 * `--square-button-size`, and width, height, min/max bounds, aspect
 * ratio, flex behaviour and padding all derive from it. The geometry
 * classes are merged after the caller's className, so an asymmetric
 * caller override (`h-8 w-6`, `px-2`, `shrink`, `max-w-full`, a
 * labelled size's `min-h-*` leaking in) can never make an icon button
 * rectangular or shrink one axis in a chrome row. A caller that needs
 * a different square sets the one token
 * (`[--square-button-size:var(--chrome-element-height)]`); a legacy
 * square `size-*` class is honoured as that same token. Labelled
 * sizes are untouched: rectangular is their correct form.
 */
const ICON_BUTTON_TOKEN: Record<string, string> = {
  icon: 'calc(var(--spacing)*8)',
  'icon-xs': 'calc(var(--spacing)*6)',
  'icon-sm': 'calc(var(--spacing)*7)',
  'icon-lg': 'calc(var(--spacing)*9)',
};

// Literal class strings only: Tailwind generates utilities from source
// text, so the token value itself travels as an inline custom property
// (below), never as a runtime-built arbitrary-property class.
const SQUARE_GEOMETRY =
  'size-(--square-button-size) min-w-(--square-button-size) max-w-(--square-button-size) min-h-(--square-button-size) max-h-(--square-button-size) aspect-square flex-none shrink-0 p-0';

/** The square token a caller asked for, from the token itself or a
 * legacy unprefixed `size-*` class (prefixed forms such as
 * `[&_svg]:size-4` size the glyph, never the button). */
function callerSquareToken(className: string | undefined): string | undefined {
  if (!className) return undefined;
  const token = [...className.matchAll(/\[--square-button-size:([^\]]+)\]/g)].at(-1)?.[1];
  // Arbitrary-value underscores are spaces in the rendered CSS value.
  if (token) return token.replaceAll('_', ' ');
  const size = [...className.matchAll(/(?:^|\s)size-(\[[^\]]+\]|\([^)]+\)|[\w./-]+)/g)].at(-1)?.[1];
  if (!size) return undefined;
  if (size.startsWith('(')) return `var${size}`;
  if (size.startsWith('[')) return size.slice(1, -1).replaceAll('_', ' ');
  if (/^\d+(\.\d+)?$/.test(size)) return `calc(var(--spacing)*${size})`;
  if (size === 'px') return '1px';
  if (size === 'full') return '100%';
  const fraction = size.match(/^(\d+)\/(\d+)$/);
  if (fraction) return `calc(100%*${fraction[1]}/${fraction[2]})`;
  return undefined;
}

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
        icon: `[--square-button-size:calc(var(--spacing)*8)] ${SQUARE_GEOMETRY}`,
        'icon-xs': `[--square-button-size:calc(var(--spacing)*6)] ${SQUARE_GEOMETRY} [&_svg:not([class*='size-'])]:size-3`,
        'icon-sm': `[--square-button-size:calc(var(--spacing)*7)] ${SQUARE_GEOMETRY}`,
        'icon-lg': `[--square-button-size:calc(var(--spacing)*9)] ${SQUARE_GEOMETRY}`,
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
  style,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  const iconToken = size ? ICON_BUTTON_TOKEN[size] : undefined;
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      data-shape={shape}
      data-size={size}
      className={cn(
        buttonVariants({ variant, shape, size, className }),
        // Geometry last: cn merge drops every asymmetric caller
        // width/height/padding/flex class in favour of the one token.
        iconToken ? SQUARE_GEOMETRY : undefined,
      )}
      style={
        iconToken
          ? {
              ...({
                '--square-button-size':
                  callerSquareToken(typeof className === 'string' ? className : undefined) ??
                  iconToken,
              } as Record<string, string>),
              ...style,
            }
          : style
      }
      {...props}
    />
  );
}

export { Button, buttonVariants };
