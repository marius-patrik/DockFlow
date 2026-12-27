import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

/**
 * UX phase 34 wiring pins: one shared NumericInput, Settings
 * delegates to it, and each adoption wave (port fields, Document
 * bars, Keychain OTP, canvas inspectors) renders it with real
 * bounds instead of raw number inputs writing on every keystroke.
 */
describe('numeric input adoption (phases 34-38)', () => {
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

  test('Slide inspector Num renders NumericInput with handler-matching bounds (phase 36)', () => {
    const source = read('src/components/slide/SlideInspector.tsx');
    expect(source).toContain('<NumericInput');
    expect(source).toContain('useId');
    expect(source).not.toContain('type="number"');
    expect(source).not.toContain('Number(e.target.value) || 0');
    // Bounds the handlers used to clamp after the fact.
    expect(source).toContain('min={0.05}');
    expect(source).toContain('min={0.02}');
    expect(source).toContain('max={1}');
    expect(source).toContain('unit="s"');
    expect(source).not.toContain('Math.max(0, v * 1000)');
  });

  test('Vector panel-controls Num renders NumericInput (phase 36)', () => {
    const source = read('src/components/illustrator/panel-controls.tsx');
    expect(source).toContain('<NumericInput');
    expect(source).toContain('useId');
    expect(source).toContain('htmlFor={id}');
    expect(source).not.toContain('type="number"');
    expect(source).not.toContain('defaultValue={value}');
  });

  test('CAD sections render NumericInput, no keystroke writes (phase 38)', () => {
    const adopted = [
      'CamSection',
      'CamAdvancedSection',
      'CustomisationSection',
      'DocumentsSection',
      'DrawingSection',
      'ElectronicsSection',
      'GenerativeSection',
      'HistorySection',
      'MaterialsSection',
      'SheetMetalSection',
      'SimulationSection',
    ];
    for (const name of adopted) {
      const source = read(`src/components/cad/${name}.tsx`);
      expect(source).toContain('<NumericInput');
      expect(source).not.toContain('Number(event.target.value) || 0');
      expect(source).not.toContain('Number(event.target.value) || 1');
    }
    // Bounds/steps the old markup declared or precision needs.
    expect(read('src/components/cad/CamSection.tsx')).toContain('0.001,');
    expect(read('src/components/cad/GenerativeSection.tsx')).toContain('min={5}');
    expect(read('src/components/cad/GenerativeSection.tsx')).toContain('max={100}');
    expect(read('src/components/cad/DocumentsSection.tsx')).toContain('max={120}');
    expect(read('src/components/cad/HistorySection.tsx')).not.toContain('defaultValue={String(');
    // Optional/string fields stay raw until an optional-value variant.
    expect(read('src/components/cad/ElectronicsSection.tsx')).toContain('powerW');
    expect(read('src/components/cad/GenerativeSection.tsx')).toContain('maxMass');
  });
});
