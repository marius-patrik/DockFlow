import { equationPreview } from '@dockflow/plugin-document/functions/symbols';
import { Node } from '@tiptap/react';

/**
 * Equation (Word parity §3 Symbols): inline atom carrying the linear
 * source; renders the Unicode preview, `data-equation` in HTML.
 * Cross-reference extraction counts `equation` nodes (§3 Links).
 * Contract: .agents/notes/requirements/document-symbols.md.
 */
export const EquationNode = Node.create({
  name: 'equation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      source: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-equation') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-equation': String(attributes.source ?? ''),
        }),
      },
      display: {
        default: false,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-equation-display') === 'true',
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.display ? { 'data-equation-display': 'true' } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-equation]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const source = String(node.attrs.source ?? '');
    return [
      'span',
      {
        ...HTMLAttributes,
        class: node.attrs.display
          ? 'dockflow-equation dockflow-equation-display'
          : 'dockflow-equation',
      },
      equationPreview(source) || '□',
    ];
  },
});
