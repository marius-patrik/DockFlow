import { Link } from '@tiptap/extension-link';

/**
 * Hyperlink mark (Word parity §3 Links): stock link attributes
 * (href/target/rel) plus `title` for the Word ScreenTip tooltip.
 * Contract: .agents/notes/requirements/document-links.md.
 */
export const DocumentLink = Link.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      title: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute('title') || null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.title ? { title: String(attributes.title) } : {},
      },
    };
  },
});
