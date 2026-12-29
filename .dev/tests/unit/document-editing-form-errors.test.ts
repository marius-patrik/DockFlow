import { describe, expect, test } from 'bun:test';
import { documentEditingFormErrors } from '../../../packages/client/src/lib/document/document-editing-form-errors';

const messages = {
  required: 'This field is required.',
  exceptions: 'Exceptions',
  replaceFrom: 'Replace',
  replaceWith: 'With',
  autoTextName: 'Entry name…',
  autoText: 'AutoText / Building Blocks',
  selectFirst: 'Select text in the document first.',
};
const blank = {
  exceptionDraft: '',
  replaceFrom: '',
  replaceTo: '',
  autoTextName: '',
  selectionEmpty: true,
};

describe('documentEditingFormErrors', () => {
  test('blank exception explains itself on its field', () => {
    expect(documentEditingFormErrors('exception', blank, messages)).toEqual([
      { fieldId: 'document-exception', label: 'Exceptions', message: messages.required },
    ]);
    expect(
      documentEditingFormErrors('exception', { ...blank, exceptionDraft: 'Dr.' }, messages),
    ).toEqual([]);
  });

  test('replacement explains each blank side in field order', () => {
    expect(documentEditingFormErrors('replacement', blank, messages)).toEqual([
      { fieldId: 'document-replace-from', label: 'Replace', message: messages.required },
      { fieldId: 'document-replace-with', label: 'With', message: messages.required },
    ]);
    expect(
      documentEditingFormErrors(
        'replacement',
        { ...blank, replaceFrom: 'teh', replaceTo: 'the' },
        messages,
      ),
    ).toEqual([]);
  });

  test('AutoText explains blank name, then empty selection', () => {
    expect(documentEditingFormErrors('autoText', blank, messages)).toEqual([
      { fieldId: 'document-autotext-name', label: 'Entry name…', message: messages.required },
    ]);
    expect(
      documentEditingFormErrors('autoText', { ...blank, autoTextName: 'Sig' }, messages),
    ).toEqual([
      {
        fieldId: 'document-autotext-name',
        label: 'AutoText / Building Blocks',
        message: messages.selectFirst,
      },
    ]);
    expect(
      documentEditingFormErrors(
        'autoText',
        { ...blank, autoTextName: 'Sig', selectionEmpty: false },
        messages,
      ),
    ).toEqual([]);
  });
});
