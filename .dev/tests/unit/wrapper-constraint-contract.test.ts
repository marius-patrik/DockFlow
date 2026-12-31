import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { ScrollArea } from '../../../packages/lib/src/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../packages/lib/src/components/ui/select';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../../packages/lib/src/components/ui/tabs';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * #1867 foundation: canonical wrappers carry the layout-constraint
 * contract themselves (min-w-0/min-h-0 so they shrink as flex/grid
 * children), and the shared ScrollArea is the same scrollbar system
 * as native containers — one --scrollbar-* token set, not a second
 * hardcoded geometry. Asserted on rendered output; the ScrollBar
 * thumb and Select item text only mount inside Base UI portals /
 * overflow state, so those two are asserted on parsed structure
 * (ts-structure), never source snippets.
 */
describe('wrapper constraint contract', () => {
  test('ScrollArea root and viewport can shrink on both axes', () => {
    const html = renderToString(createElement(ScrollArea, null, 'content'));
    expect(html).toContain('data-slot="scroll-area" class="relative min-w-0 min-h-0"');
    expect(html).toContain('class="size-full min-w-0 min-h-0 rounded-[inherit]');
  });

  test('ScrollArea scrollbar derives from the canonical --scrollbar-* tokens', () => {
    const structure = tsStructure(
      readFileSync('packages/lib/src/components/ui/scroll-area.tsx', 'utf8'),
    );
    expect(structure.stringLiterals).toContain(
      'flex touch-none bg-(--scrollbar-track) transition-colors select-none data-horizontal:h-(--scrollbar-width) data-horizontal:flex-col data-horizontal:border-t data-horizontal:border-t-transparent data-vertical:h-full data-vertical:w-(--scrollbar-width) data-vertical:border-s data-vertical:border-s-transparent',
    );
    expect(structure.stringLiterals).toContain(
      'relative flex-1 rounded-(--scrollbar-thumb-radius) bg-(--scrollbar-thumb) transition-colors hover:bg-(--scrollbar-thumb-hover) active:bg-(--scrollbar-thumb-active)',
    );
    // The tokens it derives from are registered theme variables,
    // the same values native scrollbars consume.
    const registered = THEME_VARIABLES.map((variable) => variable.name);
    for (const token of [
      '--scrollbar-width',
      '--scrollbar-thumb',
      '--scrollbar-thumb-hover',
      '--scrollbar-thumb-active',
      '--scrollbar-thumb-radius',
    ]) {
      expect(registered).toContain(token);
    }
  });

  test('Tabs root, list, trigger and content carry the shrink contract', () => {
    const html = renderToString(
      createElement(
        Tabs,
        { defaultValue: 'a' },
        createElement(
          TabsList,
          null,
          createElement(TabsTrigger, { value: 'a' }, 'Alpha'),
          createElement(TabsTrigger, { value: 'b' }, 'Beta'),
        ),
        createElement(TabsContent, { value: 'a' }, 'body'),
      ),
    );
    expect(html).toContain(
      'data-slot="tabs" class="group/tabs flex min-w-0 min-h-0 gap-2 data-horizontal:flex-col"',
    );
    expect(html).toContain('w-fit max-w-full min-w-0 items-center justify-start overflow-x-auto');
    // Triggers scroll at label width instead of cramping (#1827).
    expect(html.match(/min-w-max flex-1/g)).toHaveLength(2);
    expect(html).toContain(
      'data-slot="tabs-content" class="min-w-0 min-h-0 flex-1 text-sm outline-none"',
    );
  });

  test('SelectValue truncates instead of widening, item text likewise', () => {
    const html = renderToString(
      createElement(
        Select,
        {
          defaultValue: 'a',
          items: [{ value: 'a', label: 'A very long selected label' }],
        },
        createElement(SelectTrigger, null, createElement(SelectValue, null)),
        createElement(
          SelectContent,
          null,
          createElement(SelectItem, { value: 'a' }, 'A very long selected label'),
        ),
      ),
    );
    expect(html).toContain(
      '<span data-slot="select-value" class="flex min-w-0 flex-1 truncate text-start">A very long selected label</span>',
    );
    const structure = tsStructure(
      readFileSync('packages/lib/src/components/ui/select.tsx', 'utf8'),
    );
    expect(structure.stringLiterals).toContain('flex min-w-0 flex-1 gap-2 truncate');
  });
});
