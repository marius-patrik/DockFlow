import { describe, expect, test } from 'bun:test';
import { ensureMasters } from '@dockflow/plugin-slide/functions/slide-masters';
import { blankDeck, slideDeckSchema } from '@dockflow/plugin-slide/functions/slide-model';
import JSZip from 'jszip';
import { exportDeckToPptx, importPptxToDeck } from '../../../packages/server/src/slide-pptx';

/** Deck whose master levels exercise bullet, numbering and none (§12). */
function deckWithMasterLevels() {
  const deck = ensureMasters(blankDeck());
  const master = deck.masters[0]!;
  master.titleStyle = { ...master.titleStyle, fontSize: 40, color: '#123456' };
  master.bodyStyles[0] = {
    ...master.bodyStyles[0]!,
    listType: 'bullet',
    bulletChar: '◆',
    bulletColor: '#ff0000',
    bulletSizePct: 150,
    bulletIndentIn: 0.5,
    fontSize: 30,
  };
  master.bodyStyles[1] = {
    ...master.bodyStyles[1]!,
    listType: 'number',
    numberStyle: 'lowerRomanParen',
    numberStart: 4,
    bulletIndentIn: 0.375,
  };
  master.bodyStyles[2] = { ...master.bodyStyles[2]!, listType: 'none' };
  return deck;
}

describe('slide master bullet/numbering PPTX round-trip §12', () => {
  test('export writes per-level bullet/numbering into the master part', async () => {
    const zip = await JSZip.loadAsync(await exportDeckToPptx(deckWithMasterLevels()));
    const xml = await zip.file('ppt/slideMasters/slideMaster1.xml')!.async('string');
    const body = xml.match(/<p:bodyStyle>([\s\S]*?)<\/p:bodyStyle>/)![1]!;
    expect(body).toContain('<a:buChar char="◆"/>');
    expect(body).toContain('<a:buClr><a:srgbClr val="FF0000"/></a:buClr>');
    expect(body).toContain('<a:buSzPct val="150000"/>');
    expect(body).toContain('<a:buAutoNum type="romanLcParenR" startAt="4"/>');
    const lvl3 = body.match(/<a:lvl3pPr[\s\S]*?<\/a:lvl3pPr>/)![0];
    expect(lvl3).toContain('<a:buNone/>');
    const title = xml.match(/<p:titleStyle>([\s\S]*?)<\/p:titleStyle>/)![1]!;
    expect(title).toContain('sz="4000"');
    expect(title).toContain('<a:srgbClr val="123456"/>');
  });

  test('export -> import returns the same master level styles', async () => {
    const deck = deckWithMasterLevels();
    const imported = await importPptxToDeck(await exportDeckToPptx(deck), 'round-trip.pptx');
    expect(imported.masters).toHaveLength(1);
    expect(imported.activeMasterId).toBe(imported.masters[0]!.id);
    const [level1, level2, level3] = imported.masters[0]!.bodyStyles;
    expect(level1).toMatchObject({
      listType: 'bullet',
      bulletChar: '◆',
      bulletColor: '#ff0000',
      bulletSizePct: 150,
      bulletIndentIn: 0.5,
      fontSize: 30,
    });
    expect(level2).toMatchObject({
      listType: 'number',
      numberStyle: 'lowerRomanParen',
      numberStart: 4,
      bulletIndentIn: 0.375,
    });
    expect(level3!.listType).toBe('none');
    expect(imported.masters[0]!.bodyStyles).toHaveLength(9);
    expect(imported.masters[0]!.titleStyle).toMatchObject({
      fontSize: 40,
      color: '#123456',
      listType: 'none',
    });
    expect(slideDeckSchema.parse(JSON.parse(JSON.stringify(imported)))).toBeTruthy();
  });

  test('import reads PowerPoint-style master levels with scheme colours', async () => {
    // Generated master (no deck master): schemeClr title, buChar body levels.
    const imported = await importPptxToDeck(await exportDeckToPptx(blankDeck()), 'plain.pptx');
    const styles = imported.masters[0]!.bodyStyles;
    expect(styles).toHaveLength(9);
    expect(styles[0]).toMatchObject({ listType: 'bullet', bulletChar: '•', fontSize: 32 });
    expect(styles[1]).toMatchObject({ listType: 'bullet', bulletChar: '–', fontSize: 28 });
    expect(imported.masters[0]!.titleStyle.fontSize).toBe(44);
  });

  test('legacy master styles without list fields parse with defaults', () => {
    const deck = slideDeckSchema.parse({
      slides: [{ id: 's1', shapes: [] }],
      masters: [{ id: 'm1', bodyStyles: [{ listType: 'number', bulletChar: '§' }] }],
    });
    expect(deck.masters[0]!.bodyStyles[0]).toMatchObject({
      listType: 'number',
      bulletColor: '',
      bulletSizePct: 100,
      bulletIndentIn: 0.25,
      numberStyle: 'decimalPeriod',
      numberStart: 1,
    });
  });
});
