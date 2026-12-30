import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { EditField } from '../../../packages/client/src/components/keychain/edit-field';
import { EditTextArea } from '../../../packages/client/src/components/keychain/edit-text-area';

/**
 * Keychain label association: every visible label names its control.
 * EditField/EditTextArea generate the id when the caller does not pin
 * one, so no call site can render an unassociated label (the observed
 * keychain a11y defect).
 */
function labelFor(html: string): string | null {
  return html.match(/<label[^>]*\bfor="([^"]+)"/)?.[1] ?? null;
}

describe('keychain field labels', () => {
  test('EditField label is associated without a caller-pinned id', () => {
    const html = renderToString(
      createElement(EditField, { label: 'Username', value: 'ada', onChange: () => {} }),
    );
    const forId = labelFor(html);
    expect(forId).toBeTruthy();
    expect(html).toContain(`id="${forId}"`);
    expect(html).toContain('Username');
  });

  test('EditField keeps a caller-pinned id for form-error focus', () => {
    const html = renderToString(
      createElement(EditField, {
        id: 'keychain-otp-paste-uri',
        label: 'Paste URI',
        value: '',
        onChange: () => {},
      }),
    );
    expect(labelFor(html)).toBe('keychain-otp-paste-uri');
    expect(html).toContain('id="keychain-otp-paste-uri"');
  });

  test('EditTextArea label is associated with its textarea', () => {
    const html = renderToString(
      createElement(EditTextArea, { label: 'Notes', value: 'hello', onChange: () => {} }),
    );
    const forId = labelFor(html);
    expect(forId).toBeTruthy();
    expect(html).toContain(`<textarea`);
    expect(html).toContain(`id="${forId}"`);
  });
});
