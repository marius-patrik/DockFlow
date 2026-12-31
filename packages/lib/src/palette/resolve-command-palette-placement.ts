/**
 * `general.commandPalettePlacement`: where the command palette dialog
 * anchors. `top-center` is the stock omnibar position; corner and
 * bottom placements are profile data (the Windows profile ships
 * `bottom-left`, Start-search style) with no profile branch in code.
 * Applied as `data-command-palette-placement` on the document element;
 * geometry lives in index.css and derives from `--shell-spacing`.
 * Junk resolves to `top-center`.
 */
export const COMMAND_PALETTE_PLACEMENTS = [
  'top-center',
  'center',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
] as const;

export type CommandPalettePlacement = (typeof COMMAND_PALETTE_PLACEMENTS)[number];

export function resolveCommandPalettePlacement(value: unknown): CommandPalettePlacement {
  return (COMMAND_PALETTE_PLACEMENTS as readonly unknown[]).includes(value)
    ? (value as CommandPalettePlacement)
    : 'top-center';
}
