import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { CSSProperties } from 'react';

/**
 * Square icon-button geometry (#1903): an icon size is one token,
 * `--square-button-size`, and width, height, min/max bounds, aspect
 * ratio, flex behaviour and padding all derive from it. The default
 * token is the density control height for that size, so density and
 * touch scaling move both axes together (the pre-token `size-*`
 * classes were density-scaled by index.css; the token carries that
 * adjustability instead of a fixed spacing multiple). Caller geometry
 * is removed before the merge and geometry style keys are dropped, so
 * no asymmetric override — `h-8 w-6`, `px-2`, `shrink`, `basis-6`,
 * `sm:min-w-0`, `!max-w-none`, `[width:2rem]`, inline
 * `style={{ minWidth: 0 }}`, a labelled size's `min-h-*` leaking in —
 * can make an icon button rectangular or shrink one axis in a chrome
 * row. A caller that needs a different square sets the one token
 * (`[--square-button-size:var(--chrome-element-height)]` or the same
 * custom property in style); a legacy square `size-*` class is
 * honoured as that same token. Labelled sizes are untouched:
 * rectangular is their correct form.
 */
const ICON_BUTTON_TOKEN: Record<string, string> = {
  icon: 'var(--density-control-height)',
  'icon-xs': 'var(--density-control-height-xs)',
  'icon-sm': 'var(--density-control-height-sm)',
  'icon-lg': 'var(--density-control-height-lg)',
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

/** Caller classes that state button geometry. The cn merge alone only
 * drops unprefixed conflicts: `sm:min-w-0`, `hover:h-6` and
 * `!max-w-none` survive it and reopen one axis, and `basis-*`/`grow`
 * are not merge conflicts at all. Geometry is the token's alone, so
 * these are removed from an icon button's className outright. Glyph
 * classes (`[&_svg]:size-3`) and display/direction (`flex`,
 * `flex-col`) are not button geometry and stay. */
const GEOMETRY_CLASS =
  /^(?:[^\s:]+:)*!?-?(?:(?:min-|max-)?[hw]|size|basis|aspect|p[xytrblse]?)-|^(?:[^\s:]+:)*!?(?:shrink|grow)(?:-0)?!?$|^(?:[^\s:]+:)*!?flex-(?:\d|auto|initial|none)|^\[(?:--square-button-size|width|height|min-width|max-width|min-height|max-height|inline-size|block-size|min-inline-size|max-inline-size|min-block-size|max-block-size|flex|flex-shrink|flex-grow|flex-basis|aspect-ratio|padding(?:-[a-z-]+)?):/;

function withoutCallerGeometry(className: string | undefined): string | undefined {
  if (!className) return undefined;
  return className
    .split(/\s+/)
    .filter(
      (name) => name && (name.startsWith('[&') || !GEOMETRY_CLASS.test(name.replace(/!$/, ''))),
    )
    .join(' ');
}

/** Inline geometry keys: an inline `minWidth`/`maxHeight` overrides the
 * token's class bounds, so they are dropped for icon sizes. The token
 * custom property itself and every non-geometry key stay. */
const GEOMETRY_STYLE_KEYS = new Set([
  'width',
  'height',
  'minWidth',
  'maxWidth',
  'minHeight',
  'maxHeight',
  'inlineSize',
  'blockSize',
  'minInlineSize',
  'maxInlineSize',
  'minBlockSize',
  'maxBlockSize',
  'flex',
  'flexBasis',
  'flexShrink',
  'flexGrow',
  'aspectRatio',
  'padding',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'paddingInline',
  'paddingInlineStart',
  'paddingInlineEnd',
  'paddingBlock',
  'paddingBlockStart',
  'paddingBlockEnd',
]);

function withoutGeometryStyle(style: CSSProperties | undefined): CSSProperties | undefined {
  if (!style) return undefined;
  return Object.fromEntries(
    Object.entries(style).filter(([key]) => !GEOMETRY_STYLE_KEYS.has(key)),
  ) as CSSProperties;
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
        icon: `[--square-button-size:var(--density-control-height)] ${SQUARE_GEOMETRY}`,
        'icon-xs': `[--square-button-size:var(--density-control-height-xs)] ${SQUARE_GEOMETRY} [&_svg:not([class*='size-'])]:size-3`,
        'icon-sm': `[--square-button-size:var(--density-control-height-sm)] ${SQUARE_GEOMETRY}`,
        'icon-lg': `[--square-button-size:var(--density-control-height-lg)] ${SQUARE_GEOMETRY}`,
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
  // Base UI className/style may be state functions; resolve them here
  // so the square contract applies to the resolved values too (passing
  // a function into cva silently dropped the caller's classes).
  const buildClassName = (caller: string | undefined) =>
    cn(
      buttonVariants({
        variant,
        shape,
        size,
        className: iconToken ? withoutCallerGeometry(caller) : caller,
      }),
      // Geometry last, after caller geometry was removed above: the
      // one token is the only geometry statement left standing.
      iconToken ? SQUARE_GEOMETRY : undefined,
    );
  const buildStyle = (
    callerClass: string | undefined,
    callerStyle: CSSProperties | undefined,
  ): CSSProperties | undefined =>
    iconToken
      ? ({
          '--square-button-size': callerSquareToken(callerClass) ?? iconToken,
          ...withoutGeometryStyle(callerStyle),
        } as CSSProperties)
      : callerStyle;
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      data-shape={shape}
      data-size={size}
      className={
        typeof className === 'function'
          ? (state) => buildClassName(className(state))
          : buildClassName(className)
      }
      style={
        typeof style === 'function' || typeof className === 'function'
          ? (state) =>
              buildStyle(
                typeof className === 'function' ? className(state) : className,
                typeof style === 'function' ? style(state) : style,
              )
          : buildStyle(className, style)
      }
      {...props}
    />
  );
}

export { Button, buttonVariants };
