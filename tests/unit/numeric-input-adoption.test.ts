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
describe('numeric input adoption (phases 34-39)', () => {
describe('numeric input adoption (phases 34-37)', () => {
describe('numeric input adoption (phases 34-40)', () => {
describe('numeric input adoption (phases 34-41)', () => {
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
    expect(read('src/components/cad/ElectronicsSection.tsx')).toContain('powerW');
    expect(read('src/components/cad/GenerativeSection.tsx')).toContain('maxMass');
  });

  test('optional variant commits empty as null (phase 39)', () => {
    const source = read('src/components/NumericInput.tsx');
    expect(source).toContain('export function OptionalNumericInput');
    expect(source).toContain("allowEmpty && text.trim() === ''");
    expect(source).toContain('onChange(null)');
    // Arrow-stepping from unset starts from min ?? 0.
    expect(source).toContain('value ?? min ?? 0');
  });

  test('Document Picture/Chart bars render shared controls (phase 39)', () => {
    const picture = read('src/components/document/DocumentPictureBar.tsx');
    expect(picture).toContain('<OptionalNumericInput');
    expect(picture).toContain('id="document-picture-width"');
    expect(picture).toContain('id="document-picture-height"');
    expect(picture).not.toContain('type="number"');
    expect(picture).not.toContain('Number(event.target.value) || null');

    const chart = read('src/components/document/DocumentChartBar.tsx');
    expect(chart).toContain('<NumericInput');
    expect(chart).toContain('<OptionalNumericInput');
    expect(chart).toContain('document-chart-cell-');
    expect(chart).not.toContain('type="number"');
    expect(chart).not.toContain('Number(event.target.value) || 0');
    // Bounds match the chart normaliser clamps.
    expect(chart).toContain('{ min: 0, max: 500, step: 1 }');
    expect(chart).toContain('{ min: -100, max: 100, step: 1 }');
    expect(chart).toContain('{ min: 4, max: 40, step: 0.1 }');
    expect(chart).toContain('{ min: 3, max: 30, step: 0.1 }');
  });

  test('CAD optional/panel fields render shared controls (phase 42)', () => {
    const electronics = read('src/components/cad/ElectronicsSection.tsx');
    expect(electronics).toContain('<OptionalNumericInput');
    expect(electronics).toContain('value={component.powerW ?? null}');
    expect(electronics).toContain('powerW: powerW ?? undefined');
    expect(electronics).toContain('max={10000}');
    expect(electronics).not.toContain('type="number"');

    const generative = read('src/components/cad/GenerativeSection.tsx');
    expect(generative).toContain('useState<number | null>(null)');
    expect(generative).toContain('id="cad-generative-max-mass"');
    expect(generative).toContain('maxMass === null || outcome.massGrams <= maxMass');
    expect(generative).not.toContain('type="number"');

    const materials = read('src/components/cad/MaterialsSection.tsx');
    expect(materials).toContain('id="cad-face-index"');
    expect(materials).toContain('cad-calibration-');
    expect(materials).toContain('calibration.distance,');
    expect(materials).not.toContain('type="number"');
    expect(materials).not.toContain('Number(calibration.');

    const panel = read('src/panels/CadPanel.tsx');
    expect(panel).toContain('<NumericInput');
    expect(panel).toContain('id="cad-extrude-depth"');
    expect(panel).not.toContain('type="number"');
    expect(panel).not.toContain('Number(event.target.value)');
  test('3D inspector fields share one NumberField rendering NumericInput (phase 37)', () => {
    const shared = read('src/components/blender/NumberField.tsx');
    expect(shared).toContain('<NumericInput');
    expect(shared).toContain('useId');
    expect(shared).toContain('htmlFor={id}');
    expect(shared).not.toContain('type="number"');
    for (const name of [
      'CurveProperties',
      'MetaballProperties',
      'TextProperties',
      'LatticeProperties',
      'ModifierConstraintStack',
      'PointCloudProperties',
      'SceneObjectProperties',
      'SurfaceProperties',
      'VolumeProperties',
      'PaintProperties',
      'SculptProperties',
    ]) {
      const source = read(`src/components/blender/${name}.tsx`);
      expect(source).toContain("from './NumberField'");
      expect(source).not.toContain('function NumberField');
      expect(source).not.toContain('Number(e.target.value) || 0');
    }
    // The modifier stack copy defaulted to step 0.1; its step-less
    // array-offset fields keep that stepping explicitly.
    expect(read('src/components/blender/ModifierConstraintStack.tsx')).toContain('step="0.1"');
  test('Music/Video fields render shared control (phase 40)', () => {
    const adopted = [
      'src/components/music/music-automix-view.tsx',
      'src/components/music/music-creation-view.tsx',
      'src/components/music/music-offline-view.tsx',
      'src/components/music/music-settings-view.tsx',
      'src/components/video/VideoCastSection.tsx',
      'src/components/video/VideoSnapshotSection.tsx',
      'src/components/video/VideoSubtitlesSection.tsx',
      'src/components/video/VideoTransport.tsx',
    ];
    for (const path of adopted) {
      const source = read(path);
      expect(source).toContain('<NumericInput');
      expect(source).not.toContain('type="number"');
    }
    // Bounds the old markup/handler/normaliser enforced.
    expect(read(adopted[0] as string)).toContain('max={200}');
    expect(read(adopted[1] as string)).toContain('max={3600}');
    expect(read(adopted[2] as string)).toContain('unit="MB"');
    expect(read(adopted[3] as string)).toContain('music-setting-${key}');
    expect(read(adopted[5] as string)).toContain('max={0.95}');
    const subtitles = read(adopted[6] as string);
    expect(subtitles).toContain('min={50}');
    expect(subtitles).toContain('max={300}');
    expect(subtitles).toContain('max={45}');
    const transport = read(adopted[7] as string);
    expect(transport).toContain('unit="ms"');
    expect(transport).not.toContain('defaultValue={props.audioDelayMs}');
  test('PCB sections render NumericInput, no raw number input (phase 41)', () => {
    for (const name of [
      'BoardSetupSection',
      'GraphicsSection',
      'PlacementSection',
      'PreferencesPanel',
      'RoutingSection',
      'SchematicSymbolsSection',
      'ZonesSection',
    ]) {
      const source = read(`src/components/kicad/${name}.tsx`);
      expect(source).toContain('<NumericInput');
      expect(source).not.toContain('type="number"');
    }
    expect(read('src/components/kicad/BoardSetupSection.tsx')).toContain('max={32}');
    expect(read('src/components/kicad/BoardSetupSection.tsx')).not.toContain('|| 2');
    expect(read('src/components/kicad/PlacementSection.tsx')).toContain('step={0.25}');
    expect(read('src/components/kicad/PlacementSection.tsx')).not.toContain(
      'defaultValue={primary[key]}',
    );
    expect(read('src/components/kicad/SchematicSymbolsSection.tsx')).toContain('step={1.27}');
    expect(read('src/components/kicad/ZonesSection.tsx')).not.toContain(
      'Number(event.target.value) || 0',
    );
  });

  test('Image sections render NumericInput, no raw number input (phase 41)', () => {
    for (const name of [
      'AnalysisSection',
      'CollaborationSection',
      'OptionsSection',
      'TimelineSection',
      'TypeShapeSection',
    ]) {
      const source = read(`src/components/image/${name}.tsx`);
      expect(source).toContain('<NumericInput');
      expect(source).not.toContain('type="number"');
    }
    expect(read('src/components/image/CollaborationSection.tsx')).toContain('max={100}');
    expect(read('src/components/image/OptionsSection.tsx')).toContain('min={field.min}');
    expect(read('src/components/image/TimelineSection.tsx')).toContain('unit="ms"');
    expect(read('src/components/image/TypeShapeSection.tsx')).not.toContain('num(e.target.value)');
  });

  test('wave 10 surfaces render shared controls (phase 43)', () => {
    const adopted = [
      'src/components/document/DocumentStylesPane.tsx',
      'src/components/document/DocumentHeaderFooterBar.tsx',
      'src/components/document/WysiwygEditor.tsx',
      'src/panels/DocumentPanel.tsx',
      'src/components/github/settings-actions.tsx',
      'src/components/github/refs.tsx',
      'src/components/ShellEditPanel.tsx',
      'src/panels/SearchEditorPanel.tsx',
      'src/components/blender/EditModeSidebar.tsx',
      'src/components/blender/BrushTextureControls.tsx',
      'src/components/blender/UvProperties.tsx',
      'src/components/blender/BakeProperties.tsx',
      'src/components/blender/ShaderNodeProperties.tsx',
    ];
    for (const path of adopted) {
      const source = read(path);
      expect(source).toContain('NumericInput');
      expect(source).not.toContain('type="number"');
      expect(source).not.toContain('Number(event.target.value) ||');
      expect(source).not.toContain('Number(e.target.value) ||');
    }
    // Optional fields keep empty = inherit/continue/unset.
    expect(read('src/components/document/DocumentStylesPane.tsx')).toContain(
      'value={editing.character.format?.fontSizePt ?? null}',
    );
    expect(read('src/components/document/DocumentHeaderFooterBar.tsx')).toContain(
      'startAt: startAt === null ? null : Math.round(startAt)',
    );
    // String state became number state; payload shapes unchanged.
    expect(read('src/components/github/settings-actions.tsx')).toContain('useState(0)');
    expect(read('src/components/github/settings-actions.tsx')).toContain(
      'waitTimer: Math.round(waitTimer)',
    );
    expect(read('src/components/github/refs.tsx')).toContain(
      'requiredReviewCount: Math.round(reviews)',
    );
    // Bounds/units the old markup declared.
    expect(read('src/components/blender/EditModeSidebar.tsx')).toContain('id="loop-factor"');
    expect(read('src/panels/SearchEditorPanel.tsx')).toContain('max={10}');
    expect(read('src/components/document/WysiwygEditor.tsx')).toContain('unit="%"');
  });

  test('Vector/Image/3D panel fields render shared controls (phase 44)', () => {
    const appearance = read('src/components/illustrator/AppearancePanel.tsx');
    expect(appearance).toContain('<NumericInput');
    expect(appearance).not.toContain('type="number"');
    expect(appearance).not.toContain('Number.parseFloat(event.target.value)');

    const type = read('src/components/illustrator/TypePanel.tsx');
    expect(type).toContain('<NumericInput');
    expect(type).not.toContain('type="number"');
    expect(type).not.toContain('defaultValue={value}');

    const image = read('src/panels/ImagePanel.tsx');
    expect(image).toContain('id="image-new-doc-width"');
    expect(image).toContain('id="image-resize-w"');
    expect(image).toContain('width: resizeForm.width');
    expect(image).not.toContain('type="number"');
    expect(image).not.toContain("getElementById('image-resize-");

    const blender = read('src/panels/BlenderPanel.tsx');
    expect(blender).toContain('blender-transform-');
    expect(blender).not.toContain('type="number"');
    expect(blender).not.toContain('Number(event.target.value) || 0');
  });
});
