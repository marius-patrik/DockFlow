import { describe, expect, test } from 'bun:test';
import {
  BARCODE_FIELD_TYPES,
  BARCODE_KINDS,
  barcodeBatchPlan,
  barcodeCatalogue,
  CODE39_CHARSET,
  code39Barcode,
  displayBarcodeField,
  ean13Barcode,
  ean13CheckDigit,
  encodeBarcode,
  mergeBarcodeField,
  parseBarcodeField,
  postnetBarcode,
  postnetBarcodeField,
  upcaBarcode,
} from '../../../packages/client/src/lib/document/mailings-barcode';

describe('document mailings barcode', () => {
  test('POSTNET encodes ZIP, ZIP+4 and delivery point with check digit and frame bars', () => {
    const five = postnetBarcode('12345');
    expect(five.ok && five.value.checkDigit).toBe('5');
    expect(five.ok && five.value.bars).toHaveLength(32);
    expect(five.ok && five.value.bars[0]).toBe('tall');
    expect(five.ok && five.value.bars.at(-1)).toBe('tall');
    // Two tall bars per digit (6 digits incl. check) plus two frame bars.
    expect(five.ok && five.value.bars.filter((bar) => bar === 'tall')).toHaveLength(14);
    const nine = postnetBarcode('12345-6789');
    expect(nine.ok && nine.value.zip).toBe('123456789');
    expect(nine.ok && nine.value.bars).toHaveLength(52);
    const eleven = postnetBarcode('12345 6789 01');
    expect(eleven.ok && eleven.value.bars).toHaveLength(62);
    expect(postnetBarcode('1234')).toEqual({ ok: false, error: 'postnet-length' });
    expect(postnetBarcode('1234A')).toEqual({ ok: false, error: 'postnet-not-digits' });
    expect(postnetBarcode(12345)).toEqual({ ok: false, error: 'postnet-not-digits' });
  });

  test('Code 39 encodes start/stop, mod-43 check character and wide/narrow elements', () => {
    const plain = code39Barcode('code39');
    expect(plain.ok && plain.value.text).toBe('CODE39');
    expect(plain.ok && plain.value.symbol).toBe('*CODE39*');
    expect(plain.ok && plain.value.checkCharacter).toBeNull();
    const checked = code39Barcode('CODE39', { checkCharacter: true });
    expect(checked.ok && checked.value.checkCharacter).toBe('W');
    expect(checked.ok && checked.value.symbol).toBe('*CODE39W*');
    if (!checked.ok) throw new Error(checked.error);
    const { elements, symbol } = checked.value;
    expect(elements).toHaveLength(symbol.length * 9 + (symbol.length - 1));
    expect(elements[0]?.bar).toBe(true);
    expect(elements.at(-1)?.bar).toBe(true);
    // Invariant: every character is 9 elements with exactly three wide.
    for (let i = 0; i < symbol.length; i++) {
      const segment = elements.slice(i * 10, i * 10 + 9);
      expect(segment.filter((element) => element.wide)).toHaveLength(3);
      expect(segment.filter((element) => element.bar)).toHaveLength(5);
    }
    expect(code39Barcode('')).toEqual({ ok: false, error: 'code39-empty' });
    expect(code39Barcode('A@B')).toEqual({ ok: false, error: 'code39-character:@' });
    expect(CODE39_CHARSET).toHaveLength(43);
  });

  test('EAN-13 and UPC-A compute and verify check digits and 95 modules', () => {
    expect(ean13CheckDigit('400638133393')).toBe('1');
    const ean = ean13Barcode('400638133393');
    expect(ean.ok && ean.value.digits).toBe('4006381333931');
    expect(ean13Barcode('5901234123457').ok).toBe(true);
    if (!ean.ok) throw new Error(ean.error);
    expect(ean.value.modules).toHaveLength(95);
    expect(ean.value.modules.startsWith('101')).toBe(true);
    expect(ean.value.modules.slice(45, 50)).toBe('01010');
    expect(ean.value.modules.endsWith('101')).toBe(true);
    expect(ean13Barcode('4006381333932')).toEqual({ ok: false, error: 'ean13-check-digit' });
    expect(ean13Barcode('123')).toEqual({ ok: false, error: 'ean13-length' });
    const upc = upcaBarcode('03600029145');
    expect(upc.ok && upc.value.digits).toBe('036000291452');
    expect(upc.ok && upc.value.kind).toBe('upca');
    expect(upcaBarcode('036000291453')).toEqual({ ok: false, error: 'upca-check-digit' });
  });

  test('field instructions compose, validate and parse back', () => {
    expect(displayBarcodeField('code39', 'ABC-123', { showText: true, heightTwips: 720 })).toEqual({
      ok: true,
      value: 'DISPLAYBARCODE "ABC-123" CODE39 \\t \\h 720',
    });
    expect(displayBarcodeField('postnet', '123')).toEqual({
      ok: false,
      error: 'postnet-length',
    });
    expect(displayBarcodeField('ean13', '400638133393', { scalePercent: 0 })).toEqual({
      ok: false,
      error: 'barcode-scale',
    });
    expect(mergeBarcodeField('postnet', 'PostalCode')).toEqual({
      ok: true,
      value: 'MERGEBARCODE PostalCode POSTNET',
    });
    expect(mergeBarcodeField('postnet', 'Postal Code')).toEqual({
      ok: false,
      error: 'barcode-field-name',
    });
    expect(postnetBarcodeField('12345-6789', { fim: true })).toEqual({
      ok: true,
      value: 'BARCODE "123456789" \\u \\b',
    });
    const parsed = parseBarcodeField('DISPLAYBARCODE "ABC-123" CODE39 \\t \\h 720 \\s 150');
    expect(parsed).toEqual({
      ok: true,
      value: {
        field: 'DISPLAYBARCODE',
        kind: 'code39',
        value: 'ABC-123',
        showText: true,
        heightTwips: 720,
        scalePercent: 150,
        fim: false,
      },
    });
    const legacy = parseBarcodeField('BARCODE "123456789" \\u \\b');
    expect(legacy.ok && legacy.value.kind).toBe('postnet');
    expect(legacy.ok && legacy.value.fim).toBe(true);
    expect(parseBarcodeField('DISPLAYBARCODE "X" QR \\q 3')).toEqual({
      ok: false,
      error: 'barcode-field-type:QR',
    });
    expect(parseBarcodeField('DISPLAYBARCODE "ABC" CODE39 \\z')).toEqual({
      ok: false,
      error: 'barcode-field-switch:\\z',
    });
    expect(parseBarcodeField('MERGEFIELD Name')).toEqual({
      ok: false,
      error: 'barcode-field-syntax',
    });
  });

  test('batch plan encodes included records and names refusals by record number', () => {
    const plan = barcodeBatchPlan(
      {
        fields: ['FirstName', 'PostalCode'],
        records: [
          { FirstName: 'Ada', PostalCode: '12345' },
          { FirstName: 'Bo', PostalCode: '99999' },
          { FirstName: 'Cy', PostalCode: '12' },
          { FirstName: 'Di', PostalCode: '54321-0987' },
        ],
        included: [true, false, true, true],
      },
      'postnet',
      'postalcode',
    );
    expect(plan.field).toBe('PostalCode');
    expect(plan.entries.map((entry) => [entry.index, entry.recordNumber])).toEqual([
      [0, 1],
      [3, 3],
    ]);
    expect(plan.issues).toEqual(['record-2:postnet-length']);
    expect(barcodeBatchPlan({ fields: [], records: [] }, 'code39', 'Sku').issues).toEqual([
      'barcode-field-unknown:Sku',
    ]);
    expect(encodeBarcode('qr', 'x')).toEqual({ ok: false, error: 'barcode-kind:qr' });
    expect(BARCODE_KINDS.map((kind) => BARCODE_FIELD_TYPES[kind])).toEqual([
      'POSTNET',
      'CODE39',
      'EAN13',
      'UPCA',
    ]);
    expect(barcodeCatalogue().map((entry) => entry.kind)).toEqual(BARCODE_KINDS);
  });
});
