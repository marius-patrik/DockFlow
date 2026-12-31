import { describe, expect, test } from 'bun:test';
import { iconVariantPrefix } from '@/lib/icon-pack/icon-variant-prefix';
import { resolveFileIconMapping } from '@/lib/icon-pack/resolve-file-icon-mapping';
import { resolveFolderIconMapping } from '@/lib/icon-pack/resolve-folder-icon-mapping';
import { resolveIconThemeVariant } from '@/lib/icon-pack/resolve-icon-theme-variant';

describe('VS Code icon theme variants (§17)', () => {
  test('variant follows resolved mode; increase-contrast wins over light', () => {
    expect(resolveIconThemeVariant({ resolvedMode: 'dark', increaseContrast: false })).toBeNull();
    expect(resolveIconThemeVariant({ resolvedMode: 'light', increaseContrast: false })).toBe(
      'light',
    );
    expect(resolveIconThemeVariant({ resolvedMode: 'dark', increaseContrast: true })).toBe(
      'highContrast',
    );
    expect(resolveIconThemeVariant({ resolvedMode: 'light', increaseContrast: true })).toBe(
      'highContrast',
    );
  });

  test('junk inputs resolve to the base table, never a variant', () => {
    for (const resolvedMode of [undefined, null, 'system', 'scheduled', 42, {}]) {
      expect(resolveIconThemeVariant({ resolvedMode, increaseContrast: 'yes' })).toBeNull();
    }
    expect(resolveIconThemeVariant({ resolvedMode: 'light', increaseContrast: 1 })).toBe('light');
  });

  test('prefix matches the stored mapping keys (highcontrast, not camelCase)', () => {
    expect(iconVariantPrefix('light')).toBe('light:');
    expect(iconVariantPrefix('highContrast')).toBe('highcontrast:');
    expect(iconVariantPrefix(null)).toBe('');
    expect(iconVariantPrefix(undefined)).toBe('');
  });

  test('folder variant overrides per key and falls through to base', () => {
    const mappings = {
      folder: { icon: 'custom:folder' },
      'folder-open': { icon: 'custom:folder-open' },
      'folder:src': { icon: 'custom:src' },
      'folder-open:docs': { icon: 'custom:docs-open' },
      'light:folder': { icon: 'custom:folder-light' },
      'light:folder:src': { icon: 'custom:src-light' },
      'highcontrast:folder-open:docs': { icon: 'custom:docs-open-hc' },
    };
    // Variant per-name wins; missing variant keys fall through to base.
    expect(resolveFolderIconMapping(mappings, 'src', false, 'light')?.icon).toBe(
      'custom:src-light',
    );
    expect(resolveFolderIconMapping(mappings, 'docs', true, 'light')?.icon).toBe(
      'custom:docs-open',
    );
    expect(resolveFolderIconMapping(mappings, 'other', false, 'light')?.icon).toBe(
      'custom:folder-light',
    );
    // Open generic has no light entry: base open art, not light closed art.
    expect(resolveFolderIconMapping(mappings, 'other', true, 'light')?.icon).toBe(
      'custom:folder-open',
    );
    expect(resolveFolderIconMapping(mappings, 'docs', true, 'highContrast')?.icon).toBe(
      'custom:docs-open-hc',
    );
    // No variant: base table only, variant keys invisible.
    expect(resolveFolderIconMapping(mappings, 'src', false, null)?.icon).toBe('custom:src');
    expect(resolveFolderIconMapping(mappings, undefined, false)?.icon).toBe('custom:folder');
  });

  test('file highContrast variant resolves stored highcontrast: keys', () => {
    const mappings = {
      file: { icon: 'custom:file' },
      ts: { icon: 'custom:ts' },
      'highcontrast:file': { icon: 'custom:file-hc' },
      'highcontrast:ts': { icon: 'custom:ts-hc' },
      'light:ts': { icon: 'custom:ts-light' },
    };
    expect(resolveFileIconMapping(mappings, 'a.ts', { variant: 'highContrast' })?.icon).toBe(
      'custom:ts-hc',
    );
    expect(resolveFileIconMapping(mappings, 'a.zzz', { variant: 'highContrast' })?.icon).toBe(
      'custom:file-hc',
    );
    expect(resolveFileIconMapping(mappings, 'a.ts', { variant: 'light' })?.icon).toBe(
      'custom:ts-light',
    );
    expect(resolveFileIconMapping(mappings, 'a.ts', { variant: null })?.icon).toBe('custom:ts');
  });
});
