import { describe, expect, test } from 'bun:test';
import {
  docxMergeFieldCatalogue,
  docxXmlToSegments,
  mailingsDocxRoundTrip,
  mergeFieldInstruction,
  parseMergeFieldInstruction,
  segmentsToDocxXml,
  templateToDocxSegments,
  templateToDocxXml,
} from '../../../packages/client/src/lib/document/mailings-docx-fields';

const record = {
  Title: 'Dr.',
  FirstName: 'Ján',
  LastName: 'Novák',
  Address1: 'Hlavná 1',
  City: 'Bratislava',
  PostalCode: '811 01',
  Country: 'Slovensko',
};

describe('document mailings docx fields', () => {
  test('template writes complex MERGEFIELD/ADDRESSBLOCK/GREETINGLINE markup', () => {
    const { xml, fields, issues } = templateToDocxXml(
      '«GreetingLine»\n«AddressBlock»\nDear «FirstName» {{LastName}},',
      { record },
    );
    expect(issues).toEqual([]);
    expect(fields.map((f) => f.instruction)).toEqual([
      'GREETINGLINE',
      'ADDRESSBLOCK',
      'MERGEFIELD FirstName',
      'MERGEFIELD LastName',
    ]);
    expect(xml).toContain('<w:instrText xml:space="preserve"> MERGEFIELD FirstName </w:instrText>');
    expect(xml).toContain('w:fldCharType="begin"');
    expect(xml).toContain('w:fldCharType="separate"');
    expect(xml).toContain('w:fldCharType="end"');
    // Cached results render the recipient, address lines as breaks.
    expect(xml).toContain('Dear Dr. Novák,');
    expect(xml).toContain('Hlavná 1');
    expect(xml).toContain('<w:br/>');
    expect(xml.match(/<w:p>/g)).toHaveLength(3);
  });

  test('round-trip template → docx XML → template is stable', () => {
    const template = 'Dear «FirstName» «LastName»,\n«AddressBlock»\n«GreetingLine»';
    const trip = mailingsDocxRoundTrip(template, { record });
    expect(trip.issues).toEqual([]);
    expect(trip.stable).toBe(true);
    expect(trip.template).toBe(template);
    expect(trip.fields.map((f) => f.kind)).toEqual([
      'mergefield',
      'mergefield',
      'addressblock',
      'greetingline',
    ]);
    expect(trip.fields[0]?.resultText).toBe('Ján');
  });

  test('switches survive instruction build/parse and segment round-trip', () => {
    const instruction = mergeFieldInstruction({
      kind: 'mergefield',
      fieldName: 'First Name',
      switches: [
        { name: 'b', value: 'Dr. ' },
        { name: 'f', value: ',' },
        { name: 'm', value: null },
      ],
    });
    expect(instruction).toBe('MERGEFIELD "First Name" \\b "Dr. " \\f "," \\m');
    const parsed = parseMergeFieldInstruction(
      'ADDRESSBLOCK \\f "<<_FIRST0_>> <<_LAST0_>>" \\l 1033 \\d',
    );
    expect(parsed.issues).toEqual([]);
    expect(parsed.field?.switches).toEqual([
      { name: 'f', value: '<<_FIRST0_>> <<_LAST0_>>' },
      { name: 'l', value: '1033' },
      { name: 'd', value: null },
    ]);

    const written = templateToDocxXml('Hi «FirstName»', {
      record,
      mergeFieldSwitches: [{ name: 'b', value: 'Dr. ' }],
    });
    const read = docxXmlToSegments(written.xml);
    expect(read.template).toBe('Hi «FirstName»');
    expect(read.fields[0]?.switches).toEqual([{ name: 'b', value: 'Dr. ' }]);
    expect(read.fields[0]?.resultText).toBe('Dr. Ján');
    // Rewriting the parsed segments reproduces the same instruction.
    expect(segmentsToDocxXml(read.segments)).toContain('MERGEFIELD FirstName \\b "Dr. "');
  });

  test('parses Word fldSimple, split instrText, entities, tabs and breaks', () => {
    const xml =
      '<w:p><w:r><w:t xml:space="preserve">A &amp; B\t</w:t></w:r>' +
      '<w:fldSimple w:instr=" MERGEFIELD &quot;First Name&quot; \\b &quot;Dr. &quot; ">' +
      '<w:r><w:t>«First Name»</w:t></w:r></w:fldSimple>' +
      '<w:r><w:br/></w:r>' +
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:instrText xml:space="preserve"> GREETING</w:instrText></w:r>' +
      '<w:r><w:instrText xml:space="preserve">LINE \\e "Dear Sir or Madam," </w:instrText></w:r>' +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
      '<w:r><w:t>Dear Sir or Madam,</w:t></w:r>' +
      '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    const read = docxXmlToSegments(xml);
    expect(read.issues).toEqual([]);
    expect(read.template).toBe('A & B\t«First Name»\n«GreetingLine»');
    expect(read.fields[0]?.fieldName).toBe('First Name');
    expect(read.fields[0]?.switches).toEqual([{ name: 'b', value: 'Dr. ' }]);
    expect(read.fields[1]?.switches).toEqual([{ name: 'e', value: 'Dear Sir or Madam,' }]);
  });

  test('nested MERGEFIELD inside IF survives; outer field named', () => {
    const xml =
      '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:instrText> IF </w:instrText></w:r>' +
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:instrText> MERGEFIELD City </w:instrText></w:r>' +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
      '<w:r><w:t>Bratislava</w:t></w:r>' +
      '<w:r><w:fldChar w:fldCharType="end"/></w:r>' +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
      '<w:r><w:t>home</w:t></w:r>' +
      '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    const read = docxXmlToSegments(xml);
    expect(read.issues).toEqual(['unsupported-field:IF']);
    expect(read.template).toBe('«City»home');
    expect(read.fields.map((f) => f.fieldName)).toEqual(['City']);
  });

  test('malformed and unsupported pieces are named, text kept', () => {
    const segments = templateToDocxSegments('«» {{#if City=x}}y{{/if}} «FirstName»');
    expect(segments.issues).toEqual([
      'empty-merge-field',
      'unsupported-template-field:#if',
      'unsupported-template-field:/if',
    ]);
    expect(segments.fields.map((f) => f.fieldName)).toEqual(['FirstName']);

    const stray = docxXmlToSegments(
      '<w:p><w:r><w:t>x</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>',
    );
    expect(stray.issues).toEqual(['stray-field-end']);
    expect(stray.template).toBe('x');

    const unclosed = docxXmlToSegments(
      '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
        '<w:r><w:instrText> MERGEFIELD City </w:instrText></w:r>' +
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
        '<w:r><w:t>Bratislava</w:t></w:r></w:p>',
    );
    expect(unclosed.issues).toEqual(['unclosed-field']);
    expect(unclosed.template).toBe('«City»');
    expect(unclosed.fields[0]?.resultText).toBe('Bratislava');

    expect(parseMergeFieldInstruction('MERGEFIELD').issues).toEqual(['mergefield-missing-name']);
    expect(parseMergeFieldInstruction('PAGE').issues).toEqual(['unsupported-field:PAGE']);
  });

  test('placeholder results without a record; catalogue lists kinds', () => {
    const { xml, fields } = templateToDocxXml('«FirstName» of «City»', { paragraphs: false });
    expect(fields.map((f) => f.resultText)).toEqual(['«FirstName»', '«City»']);
    expect(xml.startsWith('<w:r>')).toBe(true);
    expect(docxMergeFieldCatalogue().kinds).toEqual(['mergefield', 'addressblock', 'greetingline']);
  });
});
