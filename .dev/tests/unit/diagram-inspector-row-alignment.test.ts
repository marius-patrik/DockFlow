import { describe, expect, test } from 'bun:test';
import { Inspector } from '@dockflow/plugin-diagram/components/diagram/Inspector';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

/** Verdict group D: inspector icon+text action rows read from the
 * beginning (start-aligned, logical/RTL-safe), like the Canvas
 * toggles already did — not centred in the full-width row. */
describe('diagram inspector row alignment', () => {
  test('auto-layout action row start-aligns its icon and label', () => {
    const html = renderToString(
      createElement(Inspector, {
        nodeCount: 2,
        edgeCount: 1,
        prefs: { grid: true, snap: false, minimap: true },
        onPrefsChange: () => {},
        direction: 'TD',
        onDirectionChange: () => {},
        onAutoLayout: () => {},
        singleNode: null,
        singleEdge: null,
        selectedCount: 0,
        onNodeData: () => {},
        onEdgeData: () => {},
        onAlign: () => {},
        onGroup: () => {},
        onUngroup: () => {},
        onDuplicate: () => {},
        onDelete: () => {},
      } as never),
    );
    const button = html.match(
      /<button[^>]*>(?:(?!<\/button>).)*Auto-layout(?:(?!<\/button>).)*<\/button>/s,
    );
    expect(button).not.toBeNull();
    const buttonHtml = button?.[0] ?? '';
    const classes = buttonHtml.match(/class="([^"]*)"/)?.[1]?.split(' ') ?? [];
    expect(classes).toContain('justify-start');
    expect(classes).toContain('text-start');
    expect(classes.filter((entry) => entry.startsWith('justify-'))).toEqual(['justify-start']);
  });
});
