import { describe, expect, test } from 'bun:test';
import { getSchema } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import { StarterKit } from '@tiptap/starter-kit';
import {
  ContentControlNode,
  contentControlProtectionPlugin,
} from '../../../packages/client/src/components/document/content-control-extension';
import { writeScopedMirror } from '../../../packages/client/src/lib/account-mirror/write-scoped-mirror';
import { addRepeatingItem } from '../../../packages/client/src/lib/document/add-repeating-item';
import { applyGroupLocks } from '../../../packages/client/src/lib/document/apply-group-locks';
import { applyXmlMapping } from '../../../packages/client/src/lib/document/apply-xml-mapping';
import { canEditContentControl } from '../../../packages/client/src/lib/document/can-edit-content-control';
import { canEditLegacyFormField } from '../../../packages/client/src/lib/document/can-edit-legacy-form-field';
import { collectContentControls } from '../../../packages/client/src/lib/document/collect-content-controls';
import { collectXmlMappings } from '../../../packages/client/src/lib/document/collect-xml-mappings';
import { contentControlDisplayText } from '../../../packages/client/src/lib/document/content-control-display-text';
import { contentControlTypst } from '../../../packages/client/src/lib/document/content-control-typst';
import {
  CONTENT_CONTROL_CATALOGUE,
  CONTENT_CONTROL_KINDS,
} from '../../../packages/client/src/lib/document/content-controls';
import { createContentControl } from '../../../packages/client/src/lib/document/create-content-control';
import { isLegacyFormField } from '../../../packages/client/src/lib/document/is-legacy-form-field';
import { normalizeContentControl } from '../../../packages/client/src/lib/document/normalize-content-control';
import { normalizeProtect } from '../../../packages/client/src/lib/document/normalize-protect';
import { normalizeXmlMappingPath } from '../../../packages/client/src/lib/document/normalize-xml-mapping-path';
import { parseContentControlTypstMarker } from '../../../packages/client/src/lib/document/parse-content-control-typst-marker';
import { protectionViolation } from '../../../packages/client/src/lib/document/protection-violation';
import { removeRepeatingItem } from '../../../packages/client/src/lib/document/remove-repeating-item';
import { resolveXmlMappings } from '../../../packages/client/src/lib/document/resolve-xml-mappings';
import type { ProtectMode } from '../../../packages/client/src/lib/document/review';
import { setRepeatingItem } from '../../../packages/client/src/lib/document/set-repeating-item';
import { validateContentControl } from '../../../packages/client/src/lib/document/validate-content-control';

const protect = (mode: ProtectMode) => normalizeProtect({ mode });
const docWith = (...controls: unknown[]) => ({
  type: 'doc',
  content: controls.map((control) => ({
    type: 'paragraph',
    content: [{ type: 'contentControl', attrs: { control } }],
  })),
});
const textDoc = (text: string, control?: unknown) => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text },
        ...(control ? [{ type: 'contentControl', attrs: { control } }] : []),
      ],
    },
  ],
});

describe('content control catalogue', () => {
  test('covers all 10 Word kinds', () => {
    expect(CONTENT_CONTROL_KINDS).toHaveLength(10);
    expect(CONTENT_CONTROL_CATALOGUE.map((entry) => entry.kind)).toEqual([
      ...CONTENT_CONTROL_KINDS,
    ]);
    for (const kind of CONTENT_CONTROL_KINDS) {
      const control = createContentControl(kind, { id: `id-${kind}` });
      expect(control.kind).toBe(kind);
      expect(control.id).toBe(`id-${kind}`);
    }
  });

  test('building-block gallery seeds options from Quick Parts', () => {
    const gallery = createContentControl('building-block-gallery');
    expect(gallery.options.map((option) => option.value)).toEqual([
      'autotext-address',
      'autotext-closing',
      'autotext-disclaimer',
      'autotext-attention',
      'property-title',
      'property-author',
      'property-subject',
      'property-keywords',
      'property-category',
      'property-comments',
      'property-company',
      'property-manager',
      'field-page',
      'field-numpages',
      'field-date',
      'field-time',
      'field-filename',
      'field-author',
      'field-title',
      'field-subject',
      'field-keywords',
      'field-comments',
      'header-title-date',
      'footer-page-x-of-y',
      'cover-title',
      'table-simple',
      'textbox-sidebar',
    ]);
    expect(gallery.options.some((option) => option.value === 'autotext-closing')).toBe(true);
    const picked = { ...gallery, value: 'autotext-closing' };
    expect(contentControlDisplayText(picked)).toBe('Kind regards,');
  });

  test('group starts with children, repeating section with one item', () => {
    expect(createContentControl('group').children).toHaveLength(2);
    expect(createContentControl('repeating-section').items).toEqual(['']);
  });
});

describe('normalizeContentControl', () => {
  test('junk input becomes a valid rich-text control', () => {
    const control = normalizeContentControl({
      kind: 'nope',
      value: 42,
      options: 'x',
      children: [null, { kind: 'checkbox', checked: 'yes' }],
      colour: 'red',
      xmlMapping: 'not a path!',
      extra: 'dropped',
    });
    expect(control.kind).toBe('rich-text');
    expect(control.value).toBe('');
    expect(control.options).toEqual([]);
    expect(control.children[1]?.checked).toBe(false);
    expect(control.colour).toBe('');
    expect(control.xmlMapping).toBe('');
    expect('extra' in control).toBe(false);
  });

  test('keeps properties: title, tag, locks, placeholder, xml mapping', () => {
    const control = normalizeContentControl({
      kind: 'plain-text',
      title: 'Customer',
      tag: 'customer-name',
      placeholder: 'Name here',
      lockContent: true,
      lockDeletion: true,
      cannotDelete: true,
      xmlMapping: 'invoice.customer.name',
      showAs: 'tags',
      colour: '#FF0000',
    });
    expect(control.title).toBe('Customer');
    expect(control.tag).toBe('customer-name');
    expect(control.placeholder).toBe('Name here');
    expect(control.lockContent && control.lockDeletion && control.cannotDelete).toBe(true);
    expect(control.xmlMapping).toBe('/invoice/customer/name');
    expect(control.showAs).toBe('tags');
    expect(control.colour).toBe('#ff0000');
  });

  test('xml path normalisation', () => {
    expect(normalizeXmlMappingPath('/a/b')).toBe('/a/b');
    expect(normalizeXmlMappingPath('a.b-c_d')).toBe('/a/b-c_d');
    expect(normalizeXmlMappingPath('')).toBe('');
    expect(normalizeXmlMappingPath('/a/1bad')).toBe('');
    expect(normalizeXmlMappingPath('/a/b c')).toBe('');
  });
});

describe('validateContentControl', () => {
  test('drop-down membership, combo box free text', () => {
    const drop = createContentControl('drop-down-list', { value: 'Nope' });
    expect(validateContentControl(drop).errors).toContain('value-not-in-list');
    expect(validateContentControl({ ...drop, value: 'Option 1' }).valid).toBe(true);
    expect(validateContentControl({ ...drop, value: '' }).valid).toBe(true);
    const combo = createContentControl('combo-box', { value: 'Free text' });
    expect(validateContentControl(combo).valid).toBe(true);
  });

  test('date picker requires a real ISO calendar date', () => {
    const date = createContentControl('date-picker');
    expect(validateContentControl({ ...date, value: '2026-12-28' }).valid).toBe(true);
    expect(validateContentControl({ ...date, value: '2026-02-30' }).errors).toContain(
      'date-not-iso',
    );
    expect(validateContentControl({ ...date, value: '28.12.2026' }).errors).toContain(
      'date-not-iso',
    );
  });

  test('plain text single line unless paragraphs allowed; picture reference', () => {
    const plain = createContentControl('plain-text', { value: 'a\nb' });
    expect(validateContentControl(plain).errors).toContain('plain-text-multiline');
    expect(validateContentControl({ ...plain, allowParagraphs: true }).valid).toBe(true);
    const picture = createContentControl('picture', { pictureSrc: 'javascript:alert(1)' });
    expect(validateContentControl(picture).errors).toContain('picture-reference');
    expect(
      validateContentControl({ ...picture, pictureSrc: 'data:image/png;base64,AA' }).valid,
    ).toBe(true);
  });
});

describe('repeating section and group', () => {
  test('add, set, remove items', () => {
    let control = createContentControl('repeating-section', { items: ['one'] });
    control = addRepeatingItem(control, 'two');
    control = addRepeatingItem(control, 'inserted', 1);
    expect(control.items).toEqual(['one', 'inserted', 'two']);
    control = setRepeatingItem(control, 0, 'ONE');
    control = removeRepeatingItem(control, 1);
    expect(control.items).toEqual(['ONE', 'two']);
    expect(contentControlDisplayText(control)).toBe('ONE\ntwo');
  });

  test('group locks propagate to descendants', () => {
    const group = createContentControl('group', {
      lockContent: true,
      cannotDelete: true,
      children: [
        createContentControl('group', {
          children: [createContentControl('plain-text', { value: 'x' })],
        }),
      ],
    });
    const locked = applyGroupLocks(group);
    const leaf = locked.children[0]?.children[0];
    expect(leaf?.lockContent).toBe(true);
    expect(leaf?.cannotDelete).toBe(true);
    expect(leaf?.lockDeletion).toBe(false);
  });
});

describe('collect and XML mapping', () => {
  const name = createContentControl('plain-text', {
    id: 'name',
    xmlMapping: '/invoice/customer/name',
    value: 'Alex',
  });
  const agree = createContentControl('checkbox', {
    id: 'agree',
    xmlMapping: '/invoice/agree',
    checked: true,
  });
  const group = createContentControl('group', {
    id: 'grp',
    children: [createContentControl('plain-text', { id: 'inner', value: 'in' })],
  });

  test('collects in document order with group children and ancestors', () => {
    const collected = collectContentControls(docWith(name, group, agree));
    expect(collected.map((entry) => entry.control.id)).toEqual(['name', 'grp', 'inner', 'agree']);
    expect(collected[2]?.parentId).toBe('grp');
    expect(collected[2]?.ancestorIds).toEqual(['grp']);
    expect(collected[3]?.blockIndex).toBe(2);
  });

  test('xml mapping syncs both ways', () => {
    const doc = docWith(name, agree);
    expect(collectXmlMappings(doc)).toEqual({
      '/invoice/customer/name': 'Alex',
      '/invoice/agree': 'true',
    });
    const resolved = resolveXmlMappings(doc, {
      '/invoice/customer/name': 'Morgan',
      '/invoice/agree': 'false',
      'bad path': 'x',
    });
    expect(resolved.applied).toEqual(['/invoice/customer/name', '/invoice/agree']);
    const after = collectContentControls(resolved.doc);
    expect(after[0]?.control.value).toBe('Morgan');
    expect(after[1]?.control.checked).toBe(false);
    const roundTrip = applyXmlMapping(resolved.doc, {}, 'to-xml');
    expect(roundTrip.customXml['/invoice/customer/name']).toBe('Morgan');
    const back = applyXmlMapping(doc, roundTrip.customXml, 'to-controls');
    expect(collectContentControls(back.doc)[0]?.control.value).toBe('Morgan');
  });
});

describe('protection interplay', () => {
  const control = createContentControl('plain-text', { id: 'c1', value: 'a' });

  test('canEditContentControl across all protect modes', () => {
    const modes: ProtectMode[] = ['none', 'read-only', 'comments', 'revisions', 'form-filling'];
    const editValue = modes.map(
      (mode) => canEditContentControl(protect(mode), control, 'edit-value').allowed,
    );
    expect(editValue).toEqual([true, false, false, false, true]);
    const properties = modes.map(
      (mode) => canEditContentControl(protect(mode), control, 'edit-properties').allowed,
    );
    expect(properties).toEqual([true, false, false, false, false]);
  });

  test('locks hold in every mode, including via ancestors', () => {
    const locked = { ...control, lockContent: true, cannotDelete: true };
    for (const mode of ['none', 'form-filling'] as ProtectMode[]) {
      expect(canEditContentControl(protect(mode), locked, 'edit-value').reason).toBe(
        'lock-content',
      );
      expect(canEditContentControl(protect(mode), locked, 'delete').reason).toBe('cannot-delete');
    }
    const group = createContentControl('group', { lockContent: true });
    expect(canEditContentControl(protect('none'), control, 'edit-value', [group]).allowed).toBe(
      false,
    );
  });

  test('legacy form fields editable only unprotected or form-filling', () => {
    for (const instruction of ['FORMTEXT', 'FORMCHECKBOX \\d 1', '{ FORMDROPDOWN }']) {
      expect(isLegacyFormField(instruction)).toBe(true);
      expect(canEditLegacyFormField(protect('form-filling'), instruction).allowed).toBe(true);
      expect(canEditLegacyFormField(protect('none'), instruction).allowed).toBe(true);
      expect(canEditLegacyFormField(protect('read-only'), instruction).allowed).toBe(false);
      expect(canEditLegacyFormField(protect('comments'), instruction).allowed).toBe(false);
    }
    expect(isLegacyFormField('DATE')).toBe(false);
    expect(canEditLegacyFormField(protect('form-filling'), 'DATE').allowed).toBe(false);
  });

  test('protectionViolation: form-filling allows values, refuses the rest', () => {
    const before = textDoc('Hello ', control);
    const valueEdit = textDoc('Hello ', { ...control, value: 'b' });
    const textEdit = textDoc('Changed ', control);
    const deleted = textDoc('Hello ');
    const propertyEdit = textDoc('Hello ', { ...control, title: 'New' });
    expect(protectionViolation(before, valueEdit, protect('form-filling'))).toBeNull();
    expect(protectionViolation(before, textEdit, protect('form-filling'))).toBe(
      'blocked-by-form-filling',
    );
    expect(protectionViolation(before, deleted, protect('form-filling'))).toBe(
      'blocked-by-form-filling',
    );
    expect(protectionViolation(before, propertyEdit, protect('form-filling'))).toBe(
      'blocked-by-form-filling',
    );
    expect(protectionViolation(before, valueEdit, protect('read-only'))).toBe(
      'blocked-by-read-only',
    );
    expect(protectionViolation(before, valueEdit, protect('comments'))).toBe('blocked-by-comments');
    expect(protectionViolation(before, textEdit, protect('none'))).toBeNull();
  });

  test('protectionViolation: legacy field result is fillable, other fields are not', () => {
    const fieldDoc = (instruction: string, result: string) => ({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'field', attrs: { instruction, result, locked: false } }],
        },
      ],
    });
    expect(
      protectionViolation(
        fieldDoc('FORMTEXT', 'a'),
        fieldDoc('FORMTEXT', 'b'),
        protect('form-filling'),
      ),
    ).toBeNull();
    expect(
      protectionViolation(fieldDoc('DATE', 'a'), fieldDoc('DATE', 'b'), protect('form-filling')),
    ).toBe('blocked-by-form-filling');
  });

  test('protectionViolation: cannot-delete and lock-content without protection', () => {
    const locked = { ...control, lockContent: true, cannotDelete: true };
    const before = textDoc('Hello ', locked);
    expect(protectionViolation(before, textDoc('Hello '), protect('none'))).toBe('cannot-delete');
    expect(
      protectionViolation(before, textDoc('Hello ', { ...locked, value: 'b' }), protect('none')),
    ).toBe('lock-content');
    // Unlocking itself (property change, same value) stays possible.
    expect(
      protectionViolation(
        before,
        textDoc('Hello ', { ...locked, lockContent: false, cannotDelete: false }),
        protect('none'),
      ),
    ).toBeNull();
  });
});

describe('typst marker round-trip', () => {
  test('value renders, placeholder does not, model round-trips', () => {
    const control = createContentControl('plain-text', {
      id: 't1',
      title: 'Name',
      tag: 'name',
      value: 'A [bracket] #tag',
      placeholder: 'Enter name',
      xmlMapping: '/customer/name',
    });
    const typst = contentControlTypst(control);
    expect(typst).toContain('dockflow-content-control:');
    expect(typst).toContain('A \\[bracket\\] \\#tag');
    const restored = parseContentControlTypstMarker(typst);
    expect(restored?.id).toBe('t1');
    expect(restored?.value).toBe('A [bracket] #tag');
    expect(restored?.xmlMapping).toBe('/customer/name');
    expect(restored?.placeholder).toBe('Enter name');
  });

  test('empty control exports marker only; checkbox and picture forms', () => {
    const empty = createContentControl('plain-text', { placeholder: 'Type here' });
    expect(
      contentControlTypst(empty)
        .split('\\n')
        .filter((l) => l.trim() !== '' && !l.includes('dockflow-content-control:')),
    ).toEqual([]);
    const checkbox = createContentControl('checkbox', { checked: true });
    expect(contentControlTypst(checkbox)).toContain('☑');
    const picture = createContentControl('picture', {
      pictureSrc: 'https://example.com/a.png',
      pictureAlt: 'A',
    });
    expect(contentControlTypst(picture)).toContain('#image("https://example.com/a.png"');
    expect(parseContentControlTypstMarker('no marker here')).toBeNull();
  });
});

describe('protection plugin (ProseMirror level)', () => {
  test('form-filling blocks text edits, allows control value edits', () => {
    const store = new Map<string, string>();
    const globalRef = globalThis as Record<string, unknown>;
    const previous = globalRef.localStorage;
    globalRef.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    };
    try {
      const schema = getSchema([StarterKit, ContentControlNode]);
      const control = createContentControl('plain-text', { id: 'c1', value: 'a' });
      const doc = schema.nodeFromJSON({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Hello ' },
              { type: 'contentControl', attrs: { control } },
            ],
          },
        ],
      });
      const state = EditorState.create({
        schema,
        doc,
        plugins: [contentControlProtectionPlugin()],
      });
      // The Review bar persists protect settings through the
      // account-scoped mirror; write through the same API so the
      // plugin reads the key it actually looks up.
      writeScopedMirror('dockflow-document-protect', JSON.stringify({ mode: 'form-filling' }));
      const textEdit = state.apply(state.tr.insertText('X', 1));
      expect(textEdit.doc.textContent).toBe('Hello ');
      const pos = 7;
      expect(state.doc.nodeAt(pos)?.type.name).toBe('contentControl');
      const valueEdit = state.apply(
        state.tr.setNodeMarkup(pos, undefined, { control: { ...control, value: 'b' } }),
      );
      expect(
        (valueEdit.doc.nodeAt(pos)?.attrs.control as { value: string } | undefined)?.value,
      ).toBe('b');
      const deletion = state.apply(state.tr.delete(pos, pos + 1));
      expect(deletion.doc.nodeAt(pos)?.type.name).toBe('contentControl');
    } finally {
      globalRef.localStorage = previous;
    }
  });
});
