import {
  type DocumentSmartArt,
  normalizeSmartArt,
  smartArtBoxStyle,
  smartArtSvg,
  smartArtToText,
} from '@dockflow/plugin-document/functions/smartart';
import { Node } from '@tiptap/react';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { arrangeAttribute, withArrangeStyle } from './arrange-attribute';

/**
 * SmartArt block (Word parity §3 Illustrations): atom node carrying
 * the normalised DocumentSmartArt model; the node view renders the
 * pure engine's SVG at real cm size, and HTML carries
 * `data-document-smartart` JSON so export agrees with the editor.
 * Contract: .agents/notes/requirements/document-smartart.md.
 */
export const DocumentSmartArtNode = Node.create({
  name: 'documentSmartArt',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      ...arrangeAttribute(),
      smartart: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-document-smartart');
          if (!raw) return null;
          try {
            return normalizeSmartArt(JSON.parse(raw));
          } catch (error) {
            ignoreCaughtError(
              'parse document smartart attribute',
              error,
              'a malformed SmartArt attribute reads as no graphic',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const graphic = normalizeSmartArt(attributes.smartart);
          return {
            'data-document-smartart': JSON.stringify(graphic),
            style: withArrangeStyle(smartArtBoxStyle(graphic), attributes.arrange),
            role: 'img',
            'aria-label': graphic.altText || smartArtToText(graphic),
          };
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-document-smartart]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const graphic = normalizeSmartArt(node.attrs.smartart as DocumentSmartArt);
    return [
      'div',
      { ...HTMLAttributes, class: 'dockflow-document-smartart' },
      smartArtToText(graphic),
    ];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'dockflow-document-smartart';
      const render = (attrs: Record<string, unknown>) => {
        const graphic = normalizeSmartArt(attrs.smartart);
        dom.setAttribute('style', withArrangeStyle(smartArtBoxStyle(graphic), attrs.arrange));
        dom.setAttribute('role', 'img');
        dom.setAttribute('aria-label', graphic.altText || smartArtToText(graphic));
        dom.innerHTML = smartArtSvg(graphic);
        const svg = dom.querySelector('svg');
        if (svg) {
          svg.setAttribute('width', '100%');
          svg.setAttribute('height', '100%');
          svg.setAttribute('style', 'display:block');
        }
      };
      render(node.attrs);
      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== 'documentSmartArt') return false;
          render(updated.attrs);
          return true;
        },
      };
    };
  },
});
