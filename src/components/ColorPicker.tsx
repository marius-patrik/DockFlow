import { cn } from 'cn';
import { useState } from 'react';
import { HexAlphaColorPicker, HexColorPicker } from 'react-colorful';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cssColorToHex } from '@/lib/color/css-color-to-hex';
import { themeColorHex } from '@/lib/theme';

export { cssColorToHex } from '@/lib/color/css-color-to-hex';
export { parseCssColor } from '@/lib/color/parse-css-color';
export { rgbaToHex } from '@/lib/color/rgba-to-hex';

/**
 * Proper colour picker (react-colorful) used everywhere colours are edited:
 * theme variables, accent colour, omnibar backdrop, settings colour fields.
 * The popover picker works in hex+alpha; the text input accepts and
 * preserves any CSS colour (hex, hsl(), oklch(), lab(), color-mix(), named, …). Picking a colour
 * emits #rrggbb, or #rrggbbaa when alpha < 1.
 */

export function ColorPicker({
  id,
  value,
  onChange,
  label,
  className,
  inputClassName,
  compact,
  disabled,
}: {
  id?: string | undefined;
  value: string;
  onChange: (value: string) => void;
  label?: string | undefined;
  className?: string;
  inputClassName?: string;
  /** Swatch-only popover emitting #rrggbb — drop-in for native colour
   * inputs in dense bars/sections (styling rule: no native pickers). */
  compact?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hex = cssColorToHex(value) ?? themeColorHex('--foreground', 'black');
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              disabled={disabled}
              id={compact ? id : undefined}
              type="button"
              aria-label={label ? `${label} colour picker` : 'Colour picker'}
              className={cn(
                'size-8 shrink-0 cursor-pointer rounded-md border border-border shadow-inner',
                compact && 'h-7 w-9',
              )}
              style={{
                background:
                  'repeating-conic-gradient(color-mix(in oklch, var(--muted-foreground) 35%, transparent) 0% 25%, transparent 0% 50%) 0 0 / 12px 12px',
              }}
            >
              <span
                className="block size-full rounded-[calc(var(--radius)*0.8)]"
                style={{ background: value }}
              />
            </button>
          }
        />
        <PopoverContent className="w-auto p-3" align="end">
          {compact ? (
            <HexColorPicker color={hex.slice(0, 7)} onChange={onChange} />
          ) : (
            <HexAlphaColorPicker color={hex} onChange={onChange} />
          )}
          <div className="mt-2 flex items-center gap-2">
            <span
              className="size-6 shrink-0 rounded border border-border"
              style={{ background: value }}
            />
            <Input
              value={value}
              className="h-7 font-mono text-xs"
              aria-label={label ? `${label} colour value` : 'Colour value'}
              onChange={(event) => onChange(event.target.value)}
            />
          </div>
        </PopoverContent>
      </Popover>
      {!compact && (
        <Input
          id={id}
          value={value}
          placeholder="#rrggbb / hsl() / oklch() / color-mix()"
          className={cn('font-mono text-xs', inputClassName)}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}
