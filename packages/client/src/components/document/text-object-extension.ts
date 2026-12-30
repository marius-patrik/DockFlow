import {
  type DocumentTextObject,
  normalizeTextObject,
  textObjectBoxStyle,
  textObjectSvg,
  textObjectToText,
} from '@dockflow/plugin-document/functions/insert-text';
import { Node } from '@tiptap/react';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

/**
 * Text object block (Word parity §3 Text): atom node carrying the
 * normalised DocumentTextObject model (text box / WordArt /
 * signature line / embedded object); the node view renders the pure
 * engine's SVG at real cm size, and HTML carries
 * `data-document-text-object` JSON so export agrees with the editor.
 * Contract: .agents/notes/requirements/document-insert-text.md.
 */
export const DocumentTextBoxNode = Node.create({
  name: 'documentTextBox',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      object: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-document-text-object');
          if (!raw) return null;
          try {
            return normalizeTextObject(JSON.parse(raw));
          } catch (error) {
            ignoreCaughtError(
              'parse document text object attribute',
              error,
              'a malformed text-object attribute reads as no object',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const object = normalizeTextObject(attributes.object);
          return {
            'data-document-text-object': JSON.stringify(object),
            style: textObjectBoxStyle(object),
            role: 'img',
            'aria-label': textObjectToText(object).slice(0, 120) || object.kind,
          };
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-document-text-object]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const object = normalizeTextObject(node.attrs.object as DocumentTextObject);
    return [
      'div',
      { ...HTMLAttributes, class: 'dockflow-document-textbox' },
      textObjectToText(object),
    ];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'dockflow-document-textbox';
      const render = (attrs: Record<string, unknown>) => {
        const object = normalizeTextObject(attrs.object);
        dom.setAttribute('style', textObjectBoxStyle(object));
        dom.setAttribute('role', 'img');
        dom.setAttribute('aria-label', textObjectToText(object).slice(0, 120) || object.kind);
        dom.innerHTML = textObjectSvg(object);
        const svg = dom.querySelector('svg');
        if (svg) {
          svg.setAttribute('width', '100%');
          svg.setAttribute('height', '100%');
          svg.setAttribute('style', 'display:block;overflow:visible');
        }
      };
      render(node.attrs);
      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== 'documentTextBox') return false;
          render(updated.attrs);
          return true;
        },
      };
    };
  },
});
