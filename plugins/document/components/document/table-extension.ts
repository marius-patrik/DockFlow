import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Table } from '@tiptap/extension-table';
import { arrangeCssStyle } from '../../functions/arrange-css-style';
import { isDefaultArrange } from '../../functions/is-default-arrange';
import { normalizeObjectArrange } from '../../functions/normalize-object-arrange';

/**
 * Table node with the shared Arrange state (Word parity §6): wrap,
 * align and z-order apply to tables through the same engine as every
 * other object; column geometry stays with the Table bar.
 * Contract: .agents/requirements/document-arrange.md.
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
