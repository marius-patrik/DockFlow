import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ObjectArrange } from '../../functions/arrange';
import { arrangeCssStyle } from '../../functions/arrange-css-style';
import { isDefaultArrange } from '../../functions/is-default-arrange';
import { normalizeObjectArrange } from '../../functions/normalize-object-arrange';

/**
 * Shared `arrange` node attribute (Word parity §6 Arrange): every
 * object node (picture, shape, drawing, chart, SmartArt, table)
 * carries the same ObjectArrange state; HTML carries
 * `data-arrange` JSON and the engine's CSS so editor and export
 * agree. Contract: .agents/requirements/document-arrange.md.
 */
export function arrangeAttribute() {
  return {
    arrange: {
      default: null,
      parseHTML: (element: HTMLElement) => {
        const raw = element.getAttribute('data-arrange');
        if (!raw) return null;
        try {
          const arrange = normalizeObjectArrange(JSON.parse(raw));
          return isDefaultArrange(arrange) ? null : arrange;
        } catch (error) {
          ignoreCaughtError(
            'parse document object arrange attribute',
            error,
            'a malformed arrange attribute reads as the default arrange',
          );
          return null;
        }
      },
      renderHTML: (attributes: Record<string, unknown>) => {
        if (!attributes.arrange) return {};
        const arrange = normalizeObjectArrange(attributes.arrange as ObjectArrange);
        if (isDefaultArrange(arrange)) return {};
        return { 'data-arrange': JSON.stringify(arrange) };
      },
    },
  };
}

/** Merge a node's own box style with its arrange style. */
export function withArrangeStyle(baseStyle: string, arrange: unknown): string {
  const extra = arrangeCssStyle(arrange);
  if (!extra) return baseStyle;
  const base = baseStyle ? `${baseStyle.replace(/;$/, '')};` : '';
  return `${base}${extra}`;
}
