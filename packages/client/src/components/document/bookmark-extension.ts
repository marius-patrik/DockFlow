import { isHiddenBookmark } from '@dockflow/plugin-document/functions/links';
import { Node } from '@tiptap/react';

/**
 * Bookmark anchor (Word parity §3 Links): inline atom carrying the
 * bookmark name; `data-bookmark` in HTML, a visible marker in the
 * editor (hidden `_` bookmarks render without the marker).
 * Contract: .agents/notes/requirements/document-links.md.
 */
export const BookmarkNode = Node.create({
  name: 'bookmark',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      name: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-bookmark') ?? '',
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-bookmark': String(attributes.name ?? ''),
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-bookmark]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const name = String(node.attrs.name ?? '');
    return [
      'span',
      {
        ...HTMLAttributes,
        class: isHiddenBookmark(name)
          ? 'dockflow-bookmark dockflow-bookmark-hidden'
          : 'dockflow-bookmark',
        'data-bookmark-name': name,
      },
    ];
  },
});
