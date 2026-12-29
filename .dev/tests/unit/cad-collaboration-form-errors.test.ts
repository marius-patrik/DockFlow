import { describe, expect, test } from 'bun:test';
import { cadCollaborationFormErrors } from '../../../packages/client/src/lib/cad/cad-collaboration-form-errors';

const messages = {
  required: 'Enter a value.',
  email: 'Invite by email',
  emailInvalid: 'Enter a valid email address.',
  comment: 'Comment',
  reply: 'Reply',
  queueOffline: 'Queue offline',
  queueNeedsSavedVersion:
    'Save the design first so the queued comment has a version to sync against.',
};
const blank = {
  email: '',
  commentBody: '',
  replyBody: '',
  replyFieldId: 'cad-collab-reply-1',
  designUpdatedAt: null,
};

describe('cadCollaborationFormErrors', () => {
  test('share explains blank then invalid email, a valid email clears it', () => {
    expect(cadCollaborationFormErrors('share', blank, messages)).toEqual([
      { fieldId: 'cad-collab-email', label: 'Invite by email', message: messages.required },
    ]);
    expect(cadCollaborationFormErrors('share', { ...blank, email: 'user' }, messages)).toEqual([
      { fieldId: 'cad-collab-email', label: 'Invite by email', message: messages.emailInvalid },
    ]);
    expect(
      cadCollaborationFormErrors('share', { ...blank, email: 'user@example.com' }, messages),
    ).toEqual([]);
  });

  test('comment explains blank, text clears it', () => {
    expect(cadCollaborationFormErrors('comment', blank, messages)).toEqual([
      { fieldId: 'cad-collab-comment', label: 'Comment', message: messages.required },
    ]);
    expect(
      cadCollaborationFormErrors('comment', { ...blank, commentBody: 'Check this face' }, messages),
    ).toEqual([]);
  });

  test('queue explains blank comment, then unsaved version, then passes', () => {
    expect(cadCollaborationFormErrors('queue', blank, messages)).toEqual([
      { fieldId: 'cad-collab-comment', label: 'Comment', message: messages.required },
    ]);
    expect(
      cadCollaborationFormErrors('queue', { ...blank, commentBody: 'Later' }, messages),
    ).toEqual([
      {
        fieldId: 'cad-collab-comment',
        label: 'Queue offline',
        message: messages.queueNeedsSavedVersion,
      },
    ]);
    expect(
      cadCollaborationFormErrors(
        'queue',
        { ...blank, commentBody: 'Later', designUpdatedAt: '2026-12-28T17:00:00Z' },
        messages,
      ),
    ).toEqual([]);
  });

  test('reply explains blank at its own field, text clears it', () => {
    expect(cadCollaborationFormErrors('reply', blank, messages)).toEqual([
      { fieldId: 'cad-collab-reply-1', label: 'Reply', message: messages.required },
    ]);
    expect(cadCollaborationFormErrors('reply', { ...blank, replyBody: 'Done' }, messages)).toEqual(
      [],
    );
  });
});
