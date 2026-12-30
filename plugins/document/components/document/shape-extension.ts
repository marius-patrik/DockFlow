import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Node } from '@tiptap/react';
import { normalizeDocumentShape } from '../../functions/normalize-document-shape';
import { shapeBoxStyle } from '../../functions/shape-box-style';
import { shapeSvg } from '../../functions/shape-svg';
import type { DocumentShape } from '../../functions/shapes';
import { arrangeAttribute, withArrangeStyle } from './arrange-attribute';

/**
 * Shape/icon block (Word parity §3 Illustrations): atom node carrying
 * the normalised DocumentShape model; the node view renders the pure
 * engine's SVG at real cm size with rotation/flips, and HTML carries
 * `data-document-shape` JSON so export agrees with the editor.
 * Contract: .agents/requirements/document-shapes-icons.md.
 */
export const DocumentShapeNode = Node.create({
  name: 'documentShape',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      ...arrangeAttribute(),
      shape: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-document-shape');
          if (!raw) return null;
          try {
            return normalizeDocumentShape(JSON.parse(raw));
          } catch (error) {
            ignoreCaughtError(
              'parse document shape attribute',
              error,
              'a malformed shape attribute reads as no shape',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const shape = normalizeDocumentShape(attributes.shape);
          return {
            'data-document-shape': JSON.stringify(shape),
            style: withArrangeStyle(shapeBoxStyle(shape), attributes.arrange),
            role: 'img',
            'aria-label': shape.altText || shape.text || shape.shapeId,
          };
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-document-shape]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const shape = normalizeDocumentShape(node.attrs.shape as DocumentShape);
    return ['div', { ...HTMLAttributes, class: 'dockflow-document-shape' }, shape.text || ''];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'dockflow-document-shape';
      const render = (attrs: Record<string, unknown>) => {
        const shape = normalizeDocumentShape(attrs.shape);
        dom.setAttribute('style', withArrangeStyle(shapeBoxStyle(shape), attrs.arrange));
        dom.setAttribute('role', 'img');
        dom.setAttribute('aria-label', shape.altText || shape.text || shape.shapeId);
        dom.innerHTML = shapeSvg(shape);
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
          if (updated.type.name !== 'documentShape') return false;
          render(updated.attrs);
          return true;
        },
      };
    };
  },
});
