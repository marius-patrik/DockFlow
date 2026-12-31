import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import {
  DEFAULT_PANEL_ICON,
  PANEL_ICON_NAMES,
  PANEL_ICONS,
} from '../../../packages/client/src/components/panel-icons';
import { RepoIcon } from '../../../packages/client/src/components/RepoIcon';
import { codiconName } from '../../../packages/client/src/lib/icon-pack/codicon-name';
import { PANEL_IDS } from '../../../packages/lib/src/panel-ids';

/**
 * Regression: `problems` defaulted to `circle-alert`, which existed in
 * the STATIC pack but not ANIMATED, so PanelIcon(problems) rendered an
 * undefined component and crashed the shell (e2e Explorer/palette
 * never opened). Every panel icon must render a real glyph — asserted
 * by rendering, not by pinning the pack source (PLAN row 3).
 */
describe('panel icons', () => {
  test('every registered panel has an icon that renders a glyph', () => {
    expect(Object.keys(PANEL_ICONS).sort()).toEqual([...PANEL_IDS].sort());
    for (const panelId of PANEL_IDS) {
      const html = renderToString(createElement(PANEL_ICONS[panelId]));
      expect(html, panelId).toContain('<svg');
    }
  });

  test('general repository glyph is registered once and is the repository default', () => {
    // `folder-git` resolves in the registry (both packs render it via
    // the panel test above) and in the codicons pack; the `github`
    // brand glyph stays registered for specifically-GitHub surfaces
    // and explicit icon-theme mappings.
    expect(PANEL_ICON_NAMES).toContain('folder-git');
    expect(PANEL_ICON_NAMES).toContain('github');
    expect(DEFAULT_PANEL_ICON.github).toBe('folder-git');
    expect(codiconName('folder-git')).toBe('repo');
    expect(codiconName('github')).toBe('github');
  });

  test('RepoIcon derives from the registry and sizes from the icon tokens', () => {
    const html = renderToString(createElement(RepoIcon));
    expect(html).toContain('<svg');
    expect(html).toContain('size-(--icon-size)');
    const small = renderToString(createElement(RepoIcon, { className: 'size-(--icon-size-sm)' }));
    expect(small).toContain('size-(--icon-size-sm)');
  });
});
