import { Mark } from '@tiptap/react';

/**
 * Comment + revision marks (Word parity §9): threaded comments and tracked
 * changes persist inside the document JSON. Contract:
 * .agents/notes/requirements/document-review.md.
 */
export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  addAttributes() {
    return {
      id: { default: '' },
      author: { default: '' },
      body: { default: '' },
      createdAt: { default: 0 },
      resolved: { default: false },
      thread: { default: '[]' },
      likedBy: { default: '[]' },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }];
  },
  renderHTML({ mark, HTMLAttributes }) {
    return [
      'span',
      {
        ...HTMLAttributes,
        class: mark.attrs.resolved
          ? 'dockflow-comment dockflow-comment-resolved'
          : 'dockflow-comment',
        'data-comment-id': String(mark.attrs.id ?? ''),
      },
      0,
    ];
  },
});

export const RevisionMark = Mark.create({
  name: 'revision',
  inclusive: false,
  addAttributes() {
    return {
      id: { default: '' },
      kind: { default: 'insert' },
      author: { default: '' },
      createdAt: { default: 0 },
      detail: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-revision-id]' }];
  },
  renderHTML({ mark, HTMLAttributes }) {
    return [
      'span',
      {
        ...HTMLAttributes,
        class: `dockflow-revision dockflow-revision-${String(mark.attrs.kind ?? 'insert')}`,
        'data-revision-id': String(mark.attrs.id ?? ''),
      },
      0,
    ];
  },
});
