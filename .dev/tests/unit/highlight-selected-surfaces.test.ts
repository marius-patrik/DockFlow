import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { BoardSidebarLists } from '../../../packages/client/src/components/kicad/BoardSidebarLists';
import { SettingsNav } from '../../../packages/client/src/components/settings/SettingsNav';
import { FOOTPRINT_LIBRARY } from '../../../packages/client/src/lib/kicad/board';

/** Selected surfaces paint through the one highlight token (PLAN
 * row 40): aria-current / data-highlight-active hooks, which the
 * index.css highlight system styles in every highlight style. */
describe('selected surfaces use the highlight token hooks', () => {
  test('settings nav marks the active section with aria-current', () => {
    const html = renderToString(
      createElement(SettingsNav, {
        items: [
          { id: 'general', label: 'General', group: 'Main', active: true, onSelect: () => {} },
          { id: 'editor', label: 'Editor', group: 'Main', active: false, onSelect: () => {} },
        ],
      }),
    );
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
  });

  test('board sidebar marks placing footprint and highlighted net active', () => {
    const placing = Object.keys(FOOTPRINT_LIBRARY)[0] ?? '';
    const html = renderToString(
      createElement(BoardSidebarLists, {
        board: { layers: [], nets: [{ id: 1, name: 'GND' }] },
        copper: [],
        hidden: new Set<string>(),
        onToggleLayer: () => {},
        activeLayer: '',
        onActiveLayer: () => {},
        placing,
        onPlacing: () => {},
        highlightNet: 1,
        onHighlightNet: () => {},
        nest: [],
      } as never),
    );
    expect(html.match(/data-highlight-active="true"/g)).toHaveLength(2);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
  });
});
