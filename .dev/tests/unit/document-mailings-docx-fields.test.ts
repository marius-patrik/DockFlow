import { describe, expect, test } from 'bun:test';
import {
  applyMergeFieldFormatting,
  docxFieldMarkersToTemplate,
  extractMailMergeFieldsFromDocumentXml,
  formatMailMergeFieldInstruction,
  type MailMergeField,
  mailMergeFieldToFldSimpleXml,
  parseMailMergeFieldInstruction,
  templateToDocxFieldMarkers,
  templateToMailMergeFields,
  unknownMergeFieldNames,
} from '../../../packages/client/src/lib/document/mailings-docx-fields';

const parseOk = (instruction: string): MailMergeField => {
  const result = parseMailMergeFieldInstruction(instruction);
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
  return result.field;
};

describe('docx merge-field instruction parse/format', () => {
  test('MERGEFIELD with switches round-trips canonically', () => {
    const field = parseOk(' MERGEFIELD FirstName \\b "Dear " \\f "," \\* Upper \\* MERGEFORMAT ');
    expect(field).toEqual({
      kind: 'mergefield',
      name: 'FirstName',
      before: 'Dear ',
      after: ',',
      format: ['Upper', 'MERGEFORMAT'],
    });
    const canonical = formatMailMergeFieldInstruction(field);
    expect(canonical).toBe('MERGEFIELD FirstName \\b "Dear " \\f "," \\* Upper \\* MERGEFORMAT');
    expect(parseOk(canonical)).toEqual(field);
    // Idempotent: formatting a re-parse changes nothing.
    expect(formatMailMergeFieldInstruction(parseOk(canonical))).toBe(canonical);
  });

  test('quoted field names with spaces and escaped quotes survive', () => {
    const field = parseOk('MERGEFIELD "Home Address" \\b "say \\"hi\\" "');
    expect(field).toMatchObject({ kind: 'mergefield', name: 'Home Address', before: 'say "hi" ' });
    expect(parseOk(formatMailMergeFieldInstruction(field))).toEqual(field);
  });

  test('ADDRESSBLOCK and GREETINGLINE switches round-trip', () => {
    const address = parseOk(
      'ADDRESSBLOCK \\c "2" \\d \\e "Slovakia" \\f "<<_COMPANY_>>" \\l "1051"',
    );
    expect(address).toEqual({
      kind: 'addressblock',
      countryCode: '2',
      omitCountry: true,
      excludedCountry: 'Slovakia',
      format: '<<_COMPANY_>>',
      languageId: '1051',
    });
    expect(parseOk(formatMailMergeFieldInstruction(address))).toEqual(address);

    const greeting = parseOk('GREETINGLINE \\e "Dear Sir or Madam," \\f "<<_TITLE0_>>"');
    expect(greeting).toEqual({
      kind: 'greetingline',
      fallback: 'Dear Sir or Madam,',
      format: '<<_TITLE0_>>',
    });
    expect(parseOk(formatMailMergeFieldInstruction(greeting))).toEqual(greeting);
  });

  test('unsupported fields and switches are refused by name', () => {
    expect(parseMailMergeFieldInstruction('PAGE \\* MERGEFORMAT')).toEqual({
      ok: false,
      reason: 'unsupported-field:PAGE',
    });
    expect(parseMailMergeFieldInstruction('MERGEFIELD City \\z "x"')).toEqual({
      ok: false,
      reason: 'unsupported-switch:\\z',
    });
    expect(parseMailMergeFieldInstruction('MERGEFIELD')).toEqual({
      ok: false,
      reason: 'mergefield-missing-name',
    });
    expect(parseMailMergeFieldInstruction('MERGEFIELD City \\b')).toEqual({
      ok: false,
      reason: 'switch-needs-argument:\\b',
    });
    expect(parseMailMergeFieldInstruction('MERGEFIELD City \\b "oops')).toEqual({
      ok: false,
      reason: 'unterminated-quote',
    });
    expect(parseMailMergeFieldInstruction('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseMailMergeFieldInstruction(null)).toEqual({ ok: false, reason: 'empty' });
    expect(parseMailMergeFieldInstruction('ADDRESSBLOCK City')).toEqual({
      ok: false,
      reason: 'addressblock-unexpected-argument',
    });
  });

  test('date and numeric pictures and mapped/vertical flags parse', () => {
    const field = parseOk('MERGEFIELD Due \\@ "yyyy-MM-dd" \\m \\v');
    expect(field).toMatchObject({ datePicture: 'yyyy-MM-dd', mapped: true, vertical: true });
    expect(parseOk(formatMailMergeFieldInstruction(field))).toEqual(field);
    expect(parseOk('MERGEFIELD Total \\# "#,##0.00"')).toMatchObject({
      numericPicture: '#,##0.00',
    });
  });
});

describe('template <-> docx fields', () => {
  test('extracts placeholders in order, rules reported not converted', () => {
    const { fields, nonFieldPlaceholders } = templateToMailMergeFields(
      'Dear «FirstName» {{LastName}},\n«AddressBlock»\n{{GreetingLine}} {{#if City=Praha}}x{{/if}} {{MergeRecord}}',
    );
    expect(fields.map((entry) => entry.field)).toEqual([
      { kind: 'mergefield', name: 'FirstName' },
      { kind: 'mergefield', name: 'LastName' },
      { kind: 'addressblock' },
      { kind: 'greetingline' },
    ]);
    expect(nonFieldPlaceholders).toEqual(['{{#if City=Praha}}', '{{/if}}', '{{MergeRecord}}']);
  });

  test('marker round-trip restores the template', () => {
    const template = 'Dear «FirstName»,\n«AddressBlock»\n«GreetingLine»';
    const marked = templateToDocxFieldMarkers(template);
    expect(marked.text).toContain('\u0001MERGEFIELD FirstName\u0002');
    expect(marked.text).toContain('\u0001ADDRESSBLOCK\u0002');
    const back = docxFieldMarkersToTemplate(marked.text);
    expect(back.text).toBe(template);
    expect(back.fields).toEqual(marked.fields);
    expect(back.refused).toEqual([]);
  });

  test('unparseable markers stay in place and are named', () => {
    const back = docxFieldMarkersToTemplate('a \u0001PAGE\u0002 b');
    expect(back.text).toBe('a \u0001PAGE\u0002 b');
    expect(back.refused).toEqual(['unsupported-field:PAGE']);
  });
});

describe('document.xml extraction', () => {
  test('fldSimple fields with entity-escaped instructions', () => {
    const xml =
      '<w:p><w:fldSimple w:instr=" MERGEFIELD FirstName \\b &quot;Dear &quot; ">' +
      '<w:r><w:t>«FirstName»</w:t></w:r></w:fldSimple></w:p>';
    const { fields, refused } = extractMailMergeFieldsFromDocumentXml(xml);
    expect(refused).toEqual([]);
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({
      form: 'simple',
      displayText: '«FirstName»',
      field: { kind: 'mergefield', name: 'FirstName', before: 'Dear ' },
    });
  });

  test('complex fields assemble split instrText and display runs', () => {
    const xml =
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:instrText xml:space="preserve"> GREETING</w:instrText></w:r>' +
      '<w:r><w:instrText xml:space="preserve">LINE \\e "Hello," </w:instrText></w:r>' +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
      '<w:r><w:t>«GreetingLine»</w:t></w:r>' +
      '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
    const { fields, refused } = extractMailMergeFieldsFromDocumentXml(xml);
    expect(refused).toEqual([]);
    expect(fields[0]).toMatchObject({
      form: 'complex',
      displayText: '«GreetingLine»',
      field: { kind: 'greetingline', fallback: 'Hello,' },
    });
  });

  test('non-merge and unterminated fields are refused by name', () => {
    const page =
      '<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>' +
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:instrText> MERGEFIELD City </w:instrText></w:r>';
    const { fields, refused } = extractMailMergeFieldsFromDocumentXml(page);
    expect(fields).toEqual([]);
    expect(refused).toEqual(['unsupported-field:PAGE', 'unterminated-complex-field']);
    expect(extractMailMergeFieldsFromDocumentXml(null)).toEqual({ fields: [], refused: [] });
  });

  test('generated fldSimple XML re-extracts to the same field', () => {
    const field: MailMergeField = {
      kind: 'mergefield',
      name: 'Company',
      before: 'Attn: ',
      format: ['Caps'],
    };
    const xml = mailMergeFieldToFldSimpleXml(field);
    const { fields, refused } = extractMailMergeFieldsFromDocumentXml(xml);
    expect(refused).toEqual([]);
    expect(fields[0]?.field).toEqual(field);
    expect(fields[0]?.displayText).toBe('«Company»');
  });
});

describe('field formatting and recipient-field check', () => {
  test('affixes only for non-empty values; case formats apply', () => {
    const field = parseOk('MERGEFIELD FirstName \\b "Dear " \\f "," \\* Upper') as Extract<
      MailMergeField,
      { kind: 'mergefield' }
    >;
    expect(applyMergeFieldFormatting(field, 'Eva')).toBe('Dear EVA,');
    expect(applyMergeFieldFormatting(field, '')).toBe('');
    expect(applyMergeFieldFormatting(field, '   ')).toBe('');
    const caps = parseOk('MERGEFIELD Name \\* Caps') as Extract<
      MailMergeField,
      { kind: 'mergefield' }
    >;
    expect(applyMergeFieldFormatting(caps, 'ján novák')).toBe('Ján Novák');
  });

  test('numeric and date pictures', () => {
    const money = parseOk('MERGEFIELD Total \\# "#,##0.00"') as Extract<
      MailMergeField,
      { kind: 'mergefield' }
    >;
    expect(applyMergeFieldFormatting(money, '1234.5')).toBe('1,234.50');
    expect(applyMergeFieldFormatting(money, 'not-a-number')).toBe('not-a-number');
    const due = parseOk('MERGEFIELD Due \\@ "yyyy-MM-dd"') as Extract<
      MailMergeField,
      { kind: 'mergefield' }
    >;
    expect(applyMergeFieldFormatting(due, '2027-05-03T10:00:00')).toBe('2027-05-03');
  });

  test('unknown merge-field names are named once, case-insensitive match', () => {
    const fields = [
      parseOk('MERGEFIELD FirstName'),
      parseOk('MERGEFIELD Nickname'),
      parseOk('MERGEFIELD nickname'),
      parseOk('ADDRESSBLOCK'),
    ];
    expect(unknownMergeFieldNames(fields, ['firstname', 'City'])).toEqual(['Nickname', 'nickname']);
  });
});
