import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Container CSS for paragraph format (direction, columns, margins, RTL). */
export function paragraphCss(shape: SlideShape): Record<string, string | number | undefined> {
  const writingMode =
    shape.textDirection === 'rotate90'
      ? 'vertical-rl'
      : shape.textDirection === 'rotate270'
        ? 'vertical-lr'
        : shape.textDirection === 'stacked'
          ? 'vertical-rl'
          : undefined;
  return {
    direction: shape.rtl ? 'rtl' : undefined,
    writingMode,
    textOrientation: shape.textDirection === 'stacked' ? 'upright' : undefined,
    columnCount: shape.columns > 1 ? shape.columns : undefined,
    columnGap: shape.columns > 1 ? `${shape.columnSpacingIn}in` : undefined,
    paddingLeft: `${shape.marginLeftIn}in`,
    paddingRight: `${shape.marginRightIn}in`,
    paddingTop: `${shape.marginTopIn}in`,
    paddingBottom: `${shape.marginBottomIn}in`,
    overflowWrap: shape.wordWrap ? 'break-word' : 'normal',
    whiteSpace: shape.wordWrap ? undefined : 'nowrap',
  };
}
