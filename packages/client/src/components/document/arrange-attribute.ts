import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { ObjectArrange } from '@/lib/document/arrange';
import { arrangeCssStyle } from '@/lib/document/arrange-css-style';
import { isDefaultArrange } from '@/lib/document/is-default-arrange';
import { normalizeObjectArrange } from '@/lib/document/normalize-object-arrange';

/**
 * Shared `arrange` node attribute (Word parity §6 Arrange): every
 * object node (picture, shape, drawing, chart, SmartArt, table)
 * carries the same ObjectArrange state; HTML carries
 * `data-arrange` JSON and the engine's CSS so editor and export
 * agree. Contract: .agents/notes/requirements/document-arrange.md.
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
