import { describe, expect, test } from 'bun:test';
import { availablePasteFormats } from '@dockflow/plugin-document/functions/available-paste-formats';
import { clearClipboard } from '@dockflow/plugin-document/functions/clear-clipboard';
import { collectClipboardItem } from '@dockflow/plugin-document/functions/collect-clipboard-item';
import { emptyClipboard } from '@dockflow/plugin-document/functions/empty-clipboard';
import { htmlToText } from '@dockflow/plugin-document/functions/html-to-text';
import { normalizePasteDefaults } from '@dockflow/plugin-document/functions/normalize-paste-defaults';
import { pasteAllClipboard } from '@dockflow/plugin-document/functions/paste-all-clipboard';
import { pasteSpecial } from '@dockflow/plugin-document/functions/paste-special';
import { rtfToText } from '@dockflow/plugin-document/functions/rtf-to-text';
import { smartPasteSpacing } from '@dockflow/plugin-document/functions/smart-paste-spacing';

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
