import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Tip as ClientTip } from '../../../packages/client/src/components/Tip';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../../packages/client/src/components/ui/collapsible';
import { Tip as LibTip } from '../../../packages/lib/src/components/Tip';

/**
 * Folder opening in the sidebar Explorer and the Explorer panel
 * (issue #1829): both surfaces render the shared DirectoryNode,
 * whose folder row carries a hover-preview Tip (default on) and is
 * the CollapsibleTrigger that expands the folder on single click.
 * Tip is a wrapper, never a sink: props a trigger injects into it
 * (onClick, aria-expanded, aria-controls) must reach the row, or
 * the click toggles nothing and folders never open. Both Tip
 * copies are pinned: Explorer imports the lib copy, client
 * surfaces the client copy, and the contract must hold in each.
 */
const folderRow = () =>
  createElement(
    'button',
    { type: 'button', 'data-explorer-path': 'src', onClick: () => undefined },
    'src',
  );
const hoverPreview = () => createElement('span', null, 'src — folder');

for (const [name, Tip] of [
  ['client Tip', ClientTip],
  ['lib Tip', LibTip],
] as const) {
  describe(`folder row trigger composition (${name})`, () => {
    test('Tip as the collapsible trigger target forwards trigger props to the row', () => {
      const html = renderToString(
        createElement(
          Collapsible,
          { open: false },
          createElement(CollapsibleTrigger, {
            render: createElement(Tip, { side: 'right', content: hoverPreview() }, folderRow()),
          }),
          createElement(CollapsibleContent, null, 'children'),
        ),
      );
      expect(html).toContain('data-explorer-path="src"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('data-slot="collapsible-trigger"');
    });

    test('Tip outside the collapsible trigger keeps trigger props on the row', () => {
      const html = renderToString(
        createElement(
          Collapsible,
          { open: true },
          createElement(
            Tip,
            { side: 'right', content: hoverPreview() },
            createElement(CollapsibleTrigger, { render: folderRow() }),
          ),
          createElement(CollapsibleContent, null, 'children'),
        ),
      );
      expect(html).toContain('data-explorer-path="src"');
      expect(html).toContain('aria-expanded="true"');
      expect(html).toContain('aria-controls=');
    });
  });
}
