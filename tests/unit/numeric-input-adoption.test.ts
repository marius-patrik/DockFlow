import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

/**
 * UX phase 34 wiring pins: one shared NumericInput, Settings
 * delegates to it, and the first adoption wave (port fields,
 * Document table bar) renders it with real bounds instead of raw
 * number/text inputs writing on every keystroke.
 */
describe('numeric input adoption (phases 34-35)', () => {
  test('shared component carries the phase 32 behaviour', () => {
    const source = read('src/components/NumericInput.tsx');
    expect(source).toContain('commitNumericInput');
    expect(source).toContain('settingsNumberInvalid');
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('ArrowUp');
  });

  test('Settings delegates instead of duplicating', () => {
    const source = read('src/components/settings/NumberSettingControl.tsx');
    expect(source).toContain("from '@/components/NumericInput'");
    expect(source).not.toContain('commitNumericInput');
  });

  test('port fields commit only valid clamped ports', () => {
    for (const path of [
      'src/components/database/connection-dialog.tsx',
      'src/components/HostSwitcher.tsx',
    ]) {
      const source = read(path);
      expect(source).toContain('<NumericInput');
      expect(source).toContain('max={65535}');
    }
  });

  test('Document table bar has no raw number input left', () => {
    const source = read('src/components/document/DocumentTableBar.tsx');
    expect(source).toContain('<NumericInput');
    expect(source).not.toContain('type="number"');
    expect(source).toContain("'table-column-width'");
  });

  test('Document Shapes/SmartArt bars have no raw number input left (phase 35)', () => {
    for (const path of [
      'src/components/document/DocumentShapesBar.tsx',
      'src/components/document/DocumentSmartArtBar.tsx',
    ]) {
      const source = read(path);
      expect(source).toContain('<NumericInput');
      expect(source).not.toContain('type="number"');
      expect(source).not.toContain('Number(event.target.value) || 0');
    }
    // Bounds match the shape/SmartArt normalisers.
    expect(read('src/components/document/DocumentShapesBar.tsx')).toContain('0.3,');
    expect(read('src/components/document/DocumentSmartArtBar.tsx')).toContain('graphic.widthCm,');
  });

  test('Keychain OTP fields commit only valid clamped values (phase 35)', () => {
    const source = read('src/components/keychain/item-editor.tsx');
    expect(source).toContain('id="keychain-otp-digits"');
    expect(source).toContain('id="keychain-otp-period"');
    expect(source).toContain('id="keychain-otp-counter"');
    expect(source).not.toContain('type="number"');
    expect(source).not.toContain('Number(value) || 6');
  });
});
