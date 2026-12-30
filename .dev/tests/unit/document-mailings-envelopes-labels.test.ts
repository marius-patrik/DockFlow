import { describe, expect, test } from 'bun:test';
import {
  addEnvelopeSection,
  envelopePlan,
  envelopesLabelsCatalogue,
  labelsDocumentPlan,
  normalizeEnvelopeOptions,
  normalizeLabelOptions,
  returnAddressFromUserInfo,
} from '../../../packages/client/src/lib/document/mailings-envelopes-labels';

const userInfo = {
  name: 'Patrik Marius',
  address1: 'Hlavná 1',
  postalCode: '811 01',
  city: 'Bratislava',
  country: 'Slovakia',
};

describe('document mailings envelopes & labels options', () => {
  test('return address defaults from user info, explicit wins, omit clears', () => {
    expect(returnAddressFromUserInfo(userInfo)).toBe(
      'Patrik Marius\nHlavná 1\n811 01 Bratislava\nSlovakia',
    );
    expect(returnAddressFromUserInfo('junk')).toBe('');
    const fromInfo = envelopePlan({ deliveryAddress: 'Eva\nKošice', userInfo });
    expect(fromInfo.returnAddressSource).toBe('user-info');
    expect(fromInfo.returnAddress).toContain('Bratislava');
    const explicit = envelopePlan({
      deliveryAddress: 'Eva',
      returnAddress: 'Sender\nPraha',
      userInfo,
    });
    expect(explicit.returnAddress).toBe('Sender\nPraha');
    expect(explicit.returnAddressSource).toBe('explicit');
    const omitted = envelopePlan({
      deliveryAddress: 'Eva',
      returnAddress: 'Sender',
      userInfo,
      options: { omitReturnAddress: true },
    });
    expect(omitted.returnAddress).toBe('');
    expect(omitted.returnAddressSource).toBe('omitted');
    expect(omitted.section?.returnAddress).toBe('');
  });

  test('envelope size catalogue, custom size, unknown size refuses by name', () => {
    expect(normalizeEnvelopeOptions({ sizeId: 'C5' }).options?.size.id).toBe('c5');
    const custom = normalizeEnvelopeOptions({ customSize: { widthMm: 250, heightMm: 125 } });
    expect(custom.options?.customSize).toBe(true);
    expect(custom.options?.size).toMatchObject({ id: 'custom', widthMm: 250, heightMm: 125 });
    const unknown = normalizeEnvelopeOptions({ sizeId: 'nope' });
    expect(unknown.options).toBeNull();
    expect(unknown.issues).toContain('unknown-envelope-size');
    expect(
      normalizeEnvelopeOptions({ customSize: { widthMm: 100, heightMm: 200 } }).issues,
    ).toContain('custom-envelope-not-landscape');
    expect(
      normalizeEnvelopeOptions({ customSize: { widthMm: 10, heightMm: 10 } }).issues,
    ).toContain('custom-envelope-size-out-of-range');
  });

  test('envelope fonts clamp with named issue; feed drives rotation and positions', () => {
    const plan = envelopePlan({
      deliveryAddress: 'Eva',
      options: {
        sizeId: 'dl',
        deliveryFont: { family: 'Georgia', sizePt: 200, bold: true },
        feed: { method: 'manual', face: 'face-down', position: 'left', rotation: 'clockwise' },
      },
    });
    expect(plan.deliveryFont).toEqual({ family: 'Georgia', sizePt: 72, bold: true });
    expect(plan.issues).toContain('delivery-font-size-out-of-range');
    expect(plan.rotationDegrees).toBe(90);
    expect(plan.positionsMm?.deliveryAddress).toEqual({ x: 88, y: 49.5 });
    expect(plan.section).toMatchObject({ kind: 'envelope-section', position: 'start' });
    const junkFeed = envelopePlan({
      deliveryAddress: 'Eva',
      options: { feed: { method: 'carrier-pigeon' } },
    });
    expect(junkFeed.feed?.method).toBe('tray');
    expect(junkFeed.issues).toContain('unknown-feed-method');
    expect(envelopePlan({}).issues).toContain('missing-delivery-address');
    expect(envelopePlan({}).section).toBeNull();
  });

  test('add envelope to document prepends once and refuses a second', () => {
    const plan = envelopePlan({ deliveryAddress: 'Eva', userInfo });
    const added = addEnvelopeSection([{ kind: 'body-section' }], plan);
    expect(added.added).toBe(true);
    expect(added.sections.map((section) => section.kind)).toEqual([
      'envelope-section',
      'body-section',
    ]);
    const again = addEnvelopeSection(added.sections, plan);
    expect(again.added).toBe(false);
    expect(again.issues).toContain('envelope-section-already-present');
    expect(again.sections).toHaveLength(2);
    expect(addEnvelopeSection('junk', envelopePlan({})).issues).toContain('no-envelope-section');
  });

  test('label vendor/product lookup is case-insensitive; unknown refuses', () => {
    const found = normalizeLabelOptions({
      vendor: 'avery',
      product: 'l7163',
      printerType: 'inkjet',
    });
    expect(found.options?.label.id).toBe('avery-l7163');
    expect(found.options?.printerType).toBe('inkjet');
    const unknown = normalizeLabelOptions({ vendor: 'Avery', product: 'XXXX' });
    expect(unknown.options).toBeNull();
    expect(unknown.issues).toContain('unknown-label-product');
    const junkPrinter = normalizeLabelOptions({
      labelId: 'avery-5160',
      printerType: 'laserjet-9000',
    });
    expect(junkPrinter.options?.printerType).toBe('laser');
    expect(junkPrinter.issues).toContain('unknown-printer-type');
  });

  test('custom label geometry must fit the page without overlapping pitch', () => {
    const fits = normalizeLabelOptions({
      customLabel: {
        widthMm: 60,
        heightMm: 30,
        columns: 3,
        rows: 8,
        marginLeftMm: 10,
        marginTopMm: 10,
        horizontalPitchMm: 65,
        verticalPitchMm: 32,
      },
    });
    expect(fits.options?.customSize).toBe(true);
    expect(fits.options?.label).toMatchObject({ pageWidthMm: 210, pageHeightMm: 297 });
    expect(
      normalizeLabelOptions({
        customLabel: { widthMm: 100, heightMm: 30, columns: 3, rows: 2 },
      }).issues,
    ).toContain('custom-label-grid-exceeds-page');
    expect(
      normalizeLabelOptions({
        customLabel: {
          widthMm: 60,
          heightMm: 30,
          columns: 2,
          rows: 2,
          horizontalPitchMm: 50,
        },
      }).issues,
    ).toContain('custom-label-pitch-overlaps');
    expect(
      normalizeLabelOptions({ customLabel: { widthMm: 60, heightMm: 30, columns: 0, rows: 2 } })
        .issues,
    ).toContain('custom-label-size-out-of-range');
  });

  test('labels document: sheet paging, full page of same, single label', () => {
    const addresses = Array.from({ length: 25 }, (_, i) => `Addr ${i + 1}`);
    const sheet = labelsDocumentPlan({ labelId: 'avery-l7160', addresses });
    expect(sheet.cellsPerPage).toBe(21);
    expect(sheet.pages).toHaveLength(2);
    expect(sheet.pages[1]?.[0]?.[0]).toBe('Addr 22');
    expect(sheet.document).toMatchObject({ kind: 'labels-document', pageCount: 2 });
    const full = labelsDocumentPlan({
      labelId: 'avery-5163',
      mode: 'full-page-same',
      address: 'Same\nAddress',
    });
    expect(full.pages[0]?.flat().every((cell) => cell === 'Same\nAddress')).toBe(true);
    const single = labelsDocumentPlan({
      labelId: 'avery-l7160',
      mode: 'single',
      address: 'One',
      single: { row: 7, column: 3 },
    });
    expect(single.pages[0]?.[6]?.[2]).toBe('One');
    expect(single.pages[0]?.flat().filter(Boolean)).toEqual(['One']);
  });

  test('single label out of range and missing address refuse by name, no pages', () => {
    const out = labelsDocumentPlan({
      labelId: 'avery-l7160',
      mode: 'single',
      address: 'One',
      single: { row: 8, column: 1 },
    });
    expect(out.pages).toEqual([]);
    expect(out.document).toBeNull();
    expect(out.issues).toContain('single-label-out-of-range');
    expect(labelsDocumentPlan({ labelId: 'avery-l7160' }).issues).toContain(
      'missing-label-address',
    );
    expect(
      labelsDocumentPlan({ labelId: 'avery-l7160', mode: 'spiral', address: 'One' }).issues,
    ).toContain('unknown-labels-mode');
  });

  test('catalogue exposes vendors, printer types and feed options', () => {
    const catalogue = envelopesLabelsCatalogue();
    expect(catalogue.vendors).toEqual(['Avery']);
    expect(catalogue.printerTypes).toContain('thermal');
    expect(catalogue.feed.rotations).toContain('counterclockwise');
    expect(catalogue.modes).toEqual(['sheet', 'full-page-same', 'single']);
  });
});
