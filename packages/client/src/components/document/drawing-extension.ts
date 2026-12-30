import { Node } from '@tiptap/react';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { DocumentDrawing } from '@/lib/document/draw';
import { drawingBoxStyle } from '@/lib/document/drawing-box-style';
import { drawingSvg } from '@/lib/document/drawing-svg';
import { normalizeDocumentDrawing } from '@/lib/document/normalize-document-drawing';
import { arrangeAttribute, withArrangeStyle } from './arrange-attribute';

/**
 * Drawing-canvas block (Word parity §4 Draw): atom node carrying the
 * normalised DocumentDrawing model; the node view renders the pure
 * engine's SVG at real cm size with wrap/align/rotation, and HTML
 * carries `data-document-drawing` JSON so export agrees with the
 * editor. Contract: .agents/notes/requirements/document-draw.md.
 */
export const DocumentDrawingNode = Node.create({
  name: 'documentDrawing',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      ...arrangeAttribute(),
      drawing: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-document-drawing');
          if (!raw) return null;
          try {
            return normalizeDocumentDrawing(JSON.parse(raw));
          } catch (error) {
            ignoreCaughtError(
              'parse document drawing attribute',
              error,
              'a malformed drawing attribute reads as no drawing',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const drawing = normalizeDocumentDrawing(attributes.drawing);
          return {
            'data-document-drawing': JSON.stringify(drawing),
            style: withArrangeStyle(drawingBoxStyle(drawing), attributes.arrange),
            role: 'img',
            'aria-label': drawing.altText || 'Drawing',
          };
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-document-drawing]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const drawing = normalizeDocumentDrawing(node.attrs.drawing as DocumentDrawing);
    return [
      'div',
      { ...HTMLAttributes, class: 'dockflow-document-drawing' },
      drawing.altText || '',
    ];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'dockflow-document-drawing';
      const render = (attrs: Record<string, unknown>) => {
        const drawing = normalizeDocumentDrawing(attrs.drawing);
        dom.setAttribute('style', withArrangeStyle(drawingBoxStyle(drawing), attrs.arrange));
        dom.setAttribute('role', 'img');
        dom.setAttribute('aria-label', drawing.altText || 'Drawing');
        dom.innerHTML = drawingSvg(drawing);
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
          if (updated.type.name !== 'documentDrawing') return false;
          render(updated.attrs);
          return true;
        },
      };
    };
  },
});
