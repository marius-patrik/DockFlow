import { Node } from '@tiptap/react';

/**
 * Field node (Word parity §11): inline atom carrying the field
 * instruction, its last result, and the lock flag. HTML round-trips
 * as `<span data-field data-result data-locked>result</span>`.
 * Contract: .agents/notes/requirements/document-fields.md.
 */
export const FieldNode = Node.create({
  name: 'field',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      instruction: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-field') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-field': String(attributes.instruction ?? ''),
        }),
      },
      result: {
        default: '',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-result') ?? element.textContent ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-result': String(attributes.result ?? ''),
        }),
      },
      locked: {
        default: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('data-locked') === 'true',
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.locked ? { 'data-locked': 'true' } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-field]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const instruction = String(node.attrs.instruction ?? '');
    const result = String(node.attrs.result ?? '');
    return [
      'span',
      {
        ...HTMLAttributes,
        class: node.attrs.locked ? 'dockflow-field dockflow-field-locked' : 'dockflow-field',
        'data-instruction': instruction,
      },
      result,
    ];
  },
});
