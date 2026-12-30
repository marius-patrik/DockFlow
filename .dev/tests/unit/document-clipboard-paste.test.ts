import { describe, expect, test } from 'bun:test';
import { availablePasteFormats } from '../../../packages/client/src/lib/document/available-paste-formats';
import { clearClipboard } from '../../../packages/client/src/lib/document/clear-clipboard';
import { collectClipboardItem } from '../../../packages/client/src/lib/document/collect-clipboard-item';
import { emptyClipboard } from '../../../packages/client/src/lib/document/empty-clipboard';
import { htmlToText } from '../../../packages/client/src/lib/document/html-to-text';
import { normalizePasteDefaults } from '../../../packages/client/src/lib/document/normalize-paste-defaults';
import { pasteAllClipboard } from '../../../packages/client/src/lib/document/paste-all-clipboard';
import { pasteSpecial } from '../../../packages/client/src/lib/document/paste-special';
import { rtfToText } from '../../../packages/client/src/lib/document/rtf-to-text';
import { smartPasteSpacing } from '../../../packages/client/src/lib/document/smart-paste-spacing';

describe('document clipboard paste', () => {
  test('paste special formats follow the payload', () => {
    const payload = { text: 'Hello world', html: '<p>Hello <b>world</b></p>' };
    expect(availablePasteFormats(payload)).toEqual(['formatted-text', 'html', 'unformatted-text']);
    expect(pasteSpecial(payload, 'formatted-text').runs).toEqual([
      { text: 'Hello ' },
      { text: 'world', bold: true },
    ]);
    expect(pasteSpecial(payload, 'formatted-text', 'text-only').runs).toEqual([
      { text: 'Hello world' },
    ]);
    expect(pasteSpecial(payload, 'picture').refusal).toContain('picture');
    expect(pasteSpecial({ picture: 'cat.png' }, 'picture').object).toEqual({
      kind: 'picture',
      reference: 'cat.png',
    });
  });

  test('html and rtf reduce to clean text', () => {
    expect(htmlToText('<p>A &amp; B</p><script>x()</script><p>C</p>')).toBe('A & B\nC');
    expect(rtfToText('{\\rtf1 Hello\\par World}')).toBe('Hello\nWorld');
  });

  test('paste defaults normalize per context', () => {
    expect(
      normalizePasteDefaults({ fromOtherPrograms: 'text-only', withinDocument: 'junk' }),
    ).toEqual({
      withinDocument: 'keep-source',
      betweenDocuments: 'keep-source',
      fromOtherPrograms: 'text-only',
    });
  });

  test('smart spacing joins words but not punctuation', () => {
    expect(smartPasteSpacing('Hello', 'world', 'again')).toBe(' world ');
    expect(smartPasteSpacing('Hello ', 'world', '.')).toBe('world');
  });

  test('office clipboard collects dedupes pastes all and clears', () => {
    let box = emptyClipboard(2);
    box = collectClipboardItem(box, { id: '1', text: 'first' });
    box = collectClipboardItem(box, { id: '2', text: 'second' });
    box = collectClipboardItem(box, { id: '3', text: 'first' });
    expect(box.items.map((item) => item.text)).toEqual(['first', 'second']);
    expect(pasteAllClipboard(box)).toBe('second\nfirst');
    expect(clearClipboard(box).items).toEqual([]);
  });
});
