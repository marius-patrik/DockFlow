import { Table } from '@tiptap/extension-table';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { arrangeCssStyle } from '@/lib/document/arrange-css-style';
import { isDefaultArrange } from '@/lib/document/is-default-arrange';
import { normalizeObjectArrange } from '@/lib/document/normalize-object-arrange';

/**
 * Table node with the shared Arrange state (Word parity §6): wrap,
 * align and z-order apply to tables through the same engine as every
 * other object; column geometry stays with the Table bar.
 * Contract: .agents/notes/requirements/document-arrange.md.
 */
export const ArrangeTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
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
              'parse document table arrange attribute',
              error,
              'a malformed arrange attribute reads as the default arrange',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          if (!attributes.arrange) return {};
          const arrange = normalizeObjectArrange(attributes.arrange);
          if (isDefaultArrange(arrange)) return {};
          const style = arrangeCssStyle(arrange);
          return {
            'data-arrange': JSON.stringify(arrange),
            ...(style ? { style } : {}),
          };
        },
      },
    };
  },
});
