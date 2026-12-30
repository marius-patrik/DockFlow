import { describe, expect, test } from 'bun:test';
import { LABELS } from '../../../packages/client/src/lib/document/mailings';
import {
  customLabelIssues,
  customLabelToLabelSize,
  envelopeLayout,
  envelopeOptionIssues,
  envelopeSectionPlan,
  findLabelOptions,
  labelPlacements,
  labelsDocumentPlan,
  normalizeCustomLabel,
  normalizeEnvelopeOptions,
  propagateLabelTemplate,
  returnAddressDefault,
} from '../../../packages/client/src/lib/document/mailings-envelope-labels';

const l7160 = {
  id: 'avery-l7160',
  vendor: 'Avery',
  product: 'L7160',
  widthMm: 63.5,
  heightMm: 38.1,
  columns: 3,
  rows: 7,
};

describe('document mailings envelope options', () => {
  test('junk options normalise to DL defaults', () => {
    const options = normalizeEnvelopeOptions({ sizeId: 'nope', feedMethod: 'sideways' });
    expect(options.sizeId).toBe('dl');
    expect(options.feedMethod).toBe('face-up-center');
    expect(options.deliveryFont).toEqual({ family: 'Calibri', sizePt: 12, bold: false });
    expect(envelopeOptionIssues({ sizeId: 'nope', feedMethod: 'sideways' })).toEqual([
      'unknown-envelope-size',
      'unknown-feed-method',
    ]);
  });

  test('auto layout centres delivery and insets return; omit drops return', () => {
    const layout = envelopeLayout(null, 'Eva Horváthová\nKošice', 'Patrik\nHradec Králové');
    expect(layout.size.id).toBe('dl');
    expect(layout.delivery.xMm).toBe(60); // (220 − 100) / 2, width capped at 100mm
    expect(layout.delivery.widthMm).toBe(100);
    expect(layout.returnAddress?.xMm).toBe(6);
    expect(layout.returnAddress?.text).toContain('Patrik');
    expect(layout.feedRotationDeg).toBe(0);

    const omitted = envelopeLayout(
      { omitReturnAddress: true, feedClockwise: true, feedMethod: 'face-down-left' },
      'Eva',
      'Patrik',
    );
    expect(omitted.returnAddress).toBeNull();
    expect(omitted.feedRotationDeg).toBe(180);
    expect(omitted.feedMethod).toBe('face-down-left');
  });

  test('explicit positions clamp onto the envelope and flag outside starts', () => {
    const layout = envelopeLayout({ deliveryFromLeftMm: 500, deliveryFromTopMm: 40 }, 'Eva', '');
    expect(layout.delivery.xMm).toBe(200); // 220 − 20
    expect(layout.delivery.yMm).toBe(40);
    expect(layout.issues).toEqual(['delivery-position-outside-envelope']);
    expect(layout.returnAddress).toBeNull(); // empty return text
  });

  test('return address default composes user info, dropping blanks', () => {
    expect(
      returnAddressDefault({
        name: 'Patrik Marius',
        address1: 'Hrubínova 1465',
        postalCode: '50002',
        city: 'Hradec Králové',
        country: 'Czechia',
      }),
    ).toBe('Patrik Marius\nHrubínova 1465\n50002 Hradec Králové\nCzechia');
    expect(returnAddressDefault(null)).toBe('');
    expect(returnAddressDefault({ name: '  ', city: 'Praha' })).toBe('Praha');
  });

  test('add-envelope plan puts a landscape envelope section first', () => {
    const plan = envelopeSectionPlan({ sizeId: 'c5' }, 'Eva', 'Patrik');
    expect(plan.position).toBe('document-start');
    expect(plan.pageWidthMm).toBe(229);
    expect(plan.pageHeightMm).toBe(162);
    expect(plan.orientation).toBe('landscape');
    expect(plan.bodySectionFollows).toBe(true);
    expect(plan.layout.delivery.text).toBe('Eva');
  });
});

describe('document mailings label options and custom labels', () => {
  test('catalogue lookup by vendor and product', () => {
    expect(findLabelOptions({ vendor: 'avery' })).toHaveLength(LABELS.length);
    expect(findLabelOptions({ product: 'l7160' })).toEqual([l7160]);
    expect(findLabelOptions({ vendor: 'Herma' })).toEqual([]);
  });

  test('fitting custom label converts; pitch and page overflow are named', () => {
    const fitting = {
      name: 'My labels',
      topMarginMm: 15.1,
      sideMarginMm: 7.2,
      labelWidthMm: 63.5,
      labelHeightMm: 38.1,
      horizontalPitchMm: 66,
      verticalPitchMm: 38.1,
      columns: 3,
      rows: 7,
    };
    expect(customLabelIssues(fitting)).toEqual([]);
    expect(customLabelToLabelSize(fitting)).toEqual({
      id: 'custom-my-labels',
      vendor: 'Custom',
      product: 'My labels',
      widthMm: 63.5,
      heightMm: 38.1,
      columns: 3,
      rows: 7,
    });
    expect(customLabelIssues({ ...fitting, horizontalPitchMm: 60 })).toEqual([
      'horizontal-pitch-too-small',
    ]);
    expect(customLabelIssues({ ...fitting, columns: 4 })).toContain('label-grid-wider-than-page');
    expect(customLabelToLabelSize({ ...fitting, rows: 9 })).toBeNull();
    expect(normalizeCustomLabel(null).name).toBe('Custom label');
  });

  test('placements run row-major, honour a partial-sheet start, paginate', () => {
    const placements = labelPlacements(l7160, 4, { startRow: 7, startColumn: 3 });
    expect(placements.map((p) => [p.page, p.row, p.column])).toEqual([
      [1, 7, 3],
      [2, 1, 1],
      [2, 1, 2],
      [2, 1, 3],
    ]);
    // Butt-cut catalogue geometry centred on A4: (210 − 3×63.5) / 2.
    expect(placements[1]?.xMm).toBe(9.75);
    expect(placements[1]?.yMm).toBe(15.15); // (297 − 7×38.1) / 2
    expect(labelPlacements(l7160, 0)).toEqual([]);
  });

  test('custom geometry drives placement pitch and margins', () => {
    const custom = {
      topMarginMm: 10,
      sideMarginMm: 5,
      labelWidthMm: 60,
      labelHeightMm: 30,
      horizontalPitchMm: 65,
      verticalPitchMm: 35,
      columns: 3,
      rows: 7,
    };
    const placements = labelPlacements(l7160, 5, { custom });
    expect(placements[1]).toMatchObject({ row: 1, column: 2, xMm: 70, yMm: 10 });
    expect(placements[4]).toMatchObject({ row: 2, column: 2, xMm: 70, yMm: 45 });
  });

  test('update labels propagates the first label to every cell', () => {
    const cells = [['«AddressBlock»', 'old'], ['stale']];
    const updated = propagateLabelTemplate(l7160, cells);
    expect(updated).toHaveLength(7);
    expect(updated.every((row) => row.length === 3)).toBe(true);
    expect(updated.flat().every((cell) => cell === '«AddressBlock»')).toBe(true);
    expect(propagateLabelTemplate(l7160, [], '«GreetingLine»')[6]?.[2]).toBe('«GreetingLine»');
  });

  test('new document from labels paginates addresses by sheet', () => {
    const addresses = Array.from({ length: 22 }, (_, i) => `Addr ${i + 1}`);
    const plan = labelsDocumentPlan(l7160, addresses);
    expect(plan.pageCount).toBe(2);
    expect(plan.labelCount).toBe(22);
    expect(plan.pages[0]?.[0]).toEqual(['Addr 1', 'Addr 2', 'Addr 3']);
    expect(plan.pages[1]?.[0]?.[0]).toBe('Addr 22');
    expect(plan.pageWidthMm).toBe(210);

    const partial = labelsDocumentPlan(l7160, ['only'], { startRow: 2, startColumn: 2 });
    expect(partial.pages[0]?.[1]?.[1]).toBe('only');
    expect(partial.pages[0]?.[0]?.[0]).toBe('');
  });
});
