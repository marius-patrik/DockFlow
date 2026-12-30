import { autoFitScale } from '@dockflow/lib/auto-fit-scale';
import { characterCss } from '@dockflow/lib/character-css';
import { expandTabStops } from '@dockflow/lib/expand-tab-stops';
import { highlightSegments } from '@dockflow/lib/highlight-segments';
import { lineSpacingCss } from '@dockflow/lib/line-spacing-css';
import { paragraphCss } from '@dockflow/lib/paragraph-css';
import { paragraphLines } from '@dockflow/lib/paragraph-lines';
import { textAlignCss } from '@dockflow/lib/text-align-css';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import type { CSSProperties } from 'react';

/** Paragraph-formatted text: per-line list markers/levels, spacing,
 * indents, tab stops (slice 7, §2.4). */
export function ParagraphText({
  shape,
  fontScale,
  highlightQuery,
}: {
  shape: SlideShape;
  fontScale: number;
  highlightQuery?: string | undefined;
}) {
  const scale = autoFitScale(shape);
  const charWidthIn = (shape.fontSize * scale * 0.52) / 72;
  const lines = paragraphLines(shape);
  return (
    <div style={paragraphCss(shape) as CSSProperties}>
      {lines.map((line) => {
        const indentIn =
          shape.indentLeftIn +
          line.level * (shape.listType === 'none' ? 0.25 : shape.bulletIndentIn);
        const marker = line.marker;
        return (
          <div
            key={line.index}
            style={{
              ...(characterCss(shape) as CSSProperties),
              ...textAlignCss(shape),
              fontSize: shape.fontSize * fontScale * scale,
              lineHeight: lineSpacingCss(shape, fontScale * scale),
              marginLeft: `${indentIn}in`,
              marginRight: `${shape.indentRightIn}in`,
              textIndent: line.index === 0 ? `${shape.indentFirstLineIn}in` : undefined,
              paddingTop: line.index > 0 ? shape.spaceBeforePt * fontScale : undefined,
              paddingBottom:
                line.index < lines.length - 1 ? shape.spaceAfterPt * fontScale : undefined,
              minHeight: '1em',
            }}
          >
            {marker &&
              (shape.listType === 'bullet' && shape.bulletImageDataUrl ? (
                <img
                  src={shape.bulletImageDataUrl}
                  alt=""
                  style={{
                    display: 'inline-block',
                    height: `${shape.bulletSizePct / 100}em`,
                    marginRight: '0.35em',
                    verticalAlign: 'baseline',
                  }}
                />
              ) : (
                <span
                  style={{
                    color: shape.bulletColor || undefined,
                    fontSize: `${shape.bulletSizePct}%`,
                    marginRight: '0.35em',
                  }}
                >
                  {marker}
                </span>
              ))}
            {highlightQuery
              ? withContentKeys(
                  highlightSegments(
                    expandTabStops(line.text, shape.tabStops, charWidthIn),
                    highlightQuery,
                  ),
                  (segment) => `${segment.match}:${segment.text}`,
                ).map(({ key, item: segment }) =>
                  segment.match ? (
                    <mark key={key}>{segment.text}</mark>
                  ) : (
                    <span key={key}>{segment.text}</span>
                  ),
                )
              : expandTabStops(line.text, shape.tabStops, charWidthIn) || ' '}
          </div>
        );
      })}
    </div>
  );
}
