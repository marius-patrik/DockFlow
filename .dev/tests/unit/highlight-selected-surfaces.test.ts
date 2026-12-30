import { describe, expect, test } from 'bun:test';
import { BoardSidebarLists } from '@dockflow/plugin-pcb/components/kicad/BoardSidebarLists';
import { FOOTPRINT_LIBRARY } from '@dockflow/plugin-pcb/functions/board';
import { SettingsNav } from '@dockflow/plugin-preferences/components/settings/SettingsNav';
import { DrawingPanel } from '@dockflow/plugin-vector/components/illustrator/DrawingPanel';
import { defaultDrawingOptions } from '@dockflow/plugin-vector/functions/illustrator/drawing';
import { FOOTPRINT_LIBRARY } from '@dockflow/plugin-pcb/functions/board';
import { defaultDrawingOptions } from '@dockflow/plugin-vector/functions/drawing';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { ToggleChips } from '../../../packages/client/src/components/github/shared';
import { DrawingPanel } from '../../../packages/client/src/components/illustrator/DrawingPanel';
import { BoardSidebarLists } from '../../../packages/client/src/components/kicad/BoardSidebarLists';
import { SettingsNav } from '../../../packages/client/src/components/settings/SettingsNav';
import { FOOTPRINT_LIBRARY } from '../../../packages/client/src/lib/kicad/board';
import {
  findingsByFile,
  isGated,
  KNOWN_FINDINGS,
  scanSource,
  scanTree,
} from '../../scripts/highlight-surfaces';
import { ToggleChips } from '../../../plugins/forge/components/github/shared';
import { BoardSidebarLists } from '../../../plugins/pcb/components/kicad/BoardSidebarLists';
import { SettingsNav } from '../../../plugins/preferences/components/SettingsNav';
import { DrawingPanel } from '../../../plugins/vector/components/illustrator/DrawingPanel';
import { isGated, scanSource } from '../../scripts/highlight-surfaces';

/** Selected surfaces paint through the one highlight token (PLAN
 * row 39): aria-current / data-highlight-active hooks, which the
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

  test('github toggle chips mark only the chosen option active', () => {
    const html = renderToString(
      createElement(ToggleChips, {
        options: [
          ['own', 'Own'],
          ['starred', 'Starred'],
        ],
        value: 'starred',
        onChange: () => {},
        ariaLabel: 'Filter',
      }),
    );
    expect(html.match(/data-highlight-active="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    // Exact paint suffix per chip: hover tint plus muted/emphasis
    // text; the active chip paints through the highlight hook above.
    expect([...html.matchAll(/text-xs ([^"]*)"/g)].map((match) => match[1])).toEqual([
      'hover:bg-accent text-muted-foreground',
      'hover:bg-accent font-medium',
    ]);
  });

  test('illustrator drawing mode marks only the chosen mode active', () => {
    const html = renderToString(
      createElement(DrawingPanel, {
        options: defaultDrawingOptions(),
        onOptions: () => {},
        mode: 'behind',
        onMode: () => {},
        hasContainer: false,
        onFinishPath: () => {},
      }),
    );
    expect(html.match(/data-highlight-active="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });

  test('scanner finds conditional selected paint, accepts hover and alpha tints', () => {
    const findings = scanSource(
      'packages/client/src/components/example.tsx',
      [
        "const a = cn('hover:bg-accent', active && 'bg-accent font-medium');",
        "const b = cn('hover:bg-accent', unread && 'bg-accent/50');",
        "const c = value === option ? 'bg-accent' : 'text-muted-foreground';",
        "const d = 'rounded-full bg-accent px-1.5';",
        "const e = cn('hover:bg-muted', selected && 'bg-muted font-medium');",
        "const f = cn('hover:bg-muted', unread && 'bg-muted/50');",
        "const g = loading ? 'h-full animate-pulse bg-primary' : 'bg-transparent';",
      ].join('\n'),
    );
    expect(findings.map((f) => f.line)).toEqual([1, 3, 5]);
    expect(isGated('packages/client/src/components/github/wiki.tsx')).toBe(true);
    expect(findings.map((f) => f.line)).toEqual([1, 3]);
    expect(isGated('plugins/forge/components/github/wiki.tsx')).toBe(true);
    expect(isGated('plugins/slide/components/slide/SlideDrawSection.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/sheet/sheet-tables-section.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/illustrator/DrawingPanel.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/blender/PaintProperties.tsx')).toBe(true);
    expect(isGated('plugins/vector/components/illustrator/DrawingPanel.tsx')).toBe(true);
    expect(isGated('plugins/3d/components/blender/PaintProperties.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/CommandPalette.tsx')).toBe(true);
    expect(isGated('packages/client/src/panels/CadPanel.tsx')).toBe(true);
    expect(isGated('packages/lib/src/components/ui/button.tsx')).toBe(true);
    expect(isGated('plugins/sheet/components/SheetPanel.tsx')).toBe(true);
    expect(isGated('packages/server/src/index.ts')).toBe(false);
  });
});

describe('highlight debt map (PLAN row 2)', () => {
  test('measured conditional selected paint equals the exact known debt', () => {
    expect(findingsByFile(scanTree())).toEqual(KNOWN_FINDINGS);
  }, 60_000);
});
