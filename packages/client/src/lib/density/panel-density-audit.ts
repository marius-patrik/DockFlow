/** One panel source file fed to the density audit. */
export interface PanelDensitySource {
  path: string;
  source: string;
}

/** Density verdict for one panel source file. */
export interface PanelDensityVerdict {
  path: string;
  /** Height classes the density CSS maps onto --density-* variables. */
  mappedHeights: number;
  /** Fixed height classes on raw elements density cannot reach. */
  fixedHeights: number;
  /** Explicit density variable / data-list-row consumption. */
  densityVars: number;
}

const HEIGHT_CLASS = /\bh-(6|7|8|9|10)\b/g;
const MAPPED_SLOT =
  /data-slot="(?:button|toggle|input|native-select|select-trigger|input-group|sidebar-input|combobox-chips)"/;
const SHARED_CONTROL = /<(?:Button|Input|NumericInput|Select|NativeSelect|select)\b/;
const DENSITY_VAR = /var\(--(?:density|list-row|tree-row|panel-menu-row|table-cell)[\w-]*\)/g;

/**
 * Classify fixed-height utilities in panel sources (TODO row 41, UX §6):
 * a height class is density-mapped when it sits on a shared control the
 * density CSS selectors cover (data-slot button/input/select families,
 * including the h-6/7/9/10 input mapping in ux-foundations.css); a height
 * class on a raw element is a bypass density cannot reach. Explicit
 * density variable consumption and data-list-row count as aware.
 */
export function panelDensityAudit(sources: PanelDensitySource[]): PanelDensityVerdict[] {
  return sources.map(({ path, source }) => {
    let mappedHeights = 0;
    let fixedHeights = 0;
    const lines = source.split('\n');
    lines.forEach((line, index) => {
      const heights = line.match(HEIGHT_CLASS)?.length ?? 0;
      if (heights === 0) return;
      // The owning element may open many lines above its className
      // (long handler props); scan back to the enclosing JSX tag open,
      // ignoring comparison/generic '<' that does not start a tag.
      const context = lines.slice(Math.max(0, index - 64), index + 1).join('\n');
      const tagOpens = [...context.matchAll(/<[A-Za-z][\w.]*/g)];
      const owner = context.slice(tagOpens.at(-1)?.index ?? 0);
      if (MAPPED_SLOT.test(owner) || SHARED_CONTROL.test(owner)) mappedHeights += heights;
      else fixedHeights += heights;
    });
    const densityVars =
      (source.match(DENSITY_VAR)?.length ?? 0) + (source.match(/data-list-row/g)?.length ?? 0);
    return { path, mappedHeights, fixedHeights, densityVars };
  });
}
