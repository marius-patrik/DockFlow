import { describe, expect, test } from 'bun:test';
import { SettingsForm as CanonicalSettingsForm } from '@dockflow/plugin-preferences/components/SettingsForm';
import { SettingsNav } from '@dockflow/plugin-preferences/components/SettingsNav';
import { KeybindingsEditor } from '@dockflow/plugin-preferences/components/settings/KeybindingsEditor';
import { SettingsForm } from '@dockflow/plugin-preferences/components/settings/SettingsForm';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';
import { registerCommand } from '../../../packages/client/src/lib/register-command';

/**
 * Preferences layout verdicts: nav and content left-aligned, canonical
 * edge scrollbar, keybindings rows wrap instead of clipping. Asserted
 * on the rendered structure (the classes that produce the layout).
 */
describe('preferences layout', () => {
  test('settings nav items stretch and left-align', () => {
    const html = renderToString(
      createElement(SettingsNav, {
        items: [
          { id: 'general', label: 'General', group: 'Main', active: true, onSelect: () => {} },
          {
            id: 'editor',
            label: 'Editor',
            group: 'Main',
            active: false,
            modifiedCount: 2,
            onSelect: () => {},
          },
        ],
        width: 176,
        onWidthChange: () => {},
      }),
    );
    // Column width is the adjustable --settings-nav-width theme token,
    // not a hardcoded oversized width class.
    expect(html).toContain('w-(--settings-nav-width)');
    expect(html).toContain('flex-col items-stretch justify-start');
    expect(html).toContain('overflow-y-auto');
    expect(html).toContain('w-full items-center justify-start');
    expect(html).toContain('min-w-0 flex-1 truncate text-start');
    expect(html).toContain('General');
    expect(html).toContain('Editor');
  });

  test('settings form scrolls natively with a left-anchored column', () => {
    const html = renderToString(
      createElement(SettingsForm, {
        sections: [],
        values: {},
        errors: {},
        search: 'zzz',
        isModified: () => false,
        onChange: () => {},
        onReset: () => {},
        onClearSearch: () => {},
      }),
    );
    // Native overflow container: themed edge scrollbar + stable gutter.
    expect(html).toContain('class="min-h-0 min-w-0 flex-1 overflow-y-auto"');
    // Column anchors to the left edge at its capped measure.
    expect(html).toContain('class="box-border w-full min-w-0 max-w-5xl space-y-8 px-6 pt-5 pb-10"');
  });

  test('settings form separates sections, never trails after the last', () => {
    const sections = SETTINGS_SCHEMA.sections
      .filter((section) => section.id !== 'editor')
      .slice(0, 3)
      .map((section) => ({ ...section, fields: [] }));
    const props = {
      values: {},
      errors: {},
      search: '',
      isModified: () => false,
      onChange: () => {},
      onReset: () => {},
      onClearSearch: () => {},
    };
    for (const Form of [CanonicalSettingsForm, SettingsForm]) {
      const three = renderToString(createElement(Form, { ...props, sections }));
      expect(three.match(/data-slot="separator"/g)).toHaveLength(2);
      const one = renderToString(createElement(Form, { ...props, sections: sections.slice(0, 1) }));
      expect(one.match(/data-slot="separator"/g) ?? []).toHaveLength(0);
    }
  });

  test('keybindings editor left-aligns and rows wrap with fixed controls', () => {
    const dispose = registerCommand({
      id: 'test.layout-command',
      label: 'Layout command with a long label',
      category: 'Test',
      defaultBinding: 'mod+shift+l',
    });
    const html = renderToString(createElement(KeybindingsEditor));
    dispose();
    expect(html).toContain(
      'class="box-border w-full min-w-0 max-w-4xl space-y-6 px-6 pt-5 pb-10 text-start"',
    );
    expect(html).toContain('flex flex-wrap items-start justify-between gap-2');
    expect(html).toContain('flex flex-wrap items-center gap-2');
    expect(html).toContain('min-w-0 flex-1 basis-48 truncate text-start');
    expect(html).toContain('min-w-24 shrink-0 font-mono');
  });
});
