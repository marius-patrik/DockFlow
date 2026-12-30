import { describe, expect, test } from 'bun:test';
import { addVersion } from '../../../packages/client/src/lib/illustrator/add-version';
import { applyDocumentSetup } from '../../../packages/client/src/lib/illustrator/apply-document-setup';
import { autosaveDue } from '../../../packages/client/src/lib/illustrator/autosave-due';
import { builtinTemplates } from '../../../packages/client/src/lib/illustrator/builtin-templates';
import { changeColourProfile } from '../../../packages/client/src/lib/illustrator/change-colour-profile';
import { clearRecents } from '../../../packages/client/src/lib/illustrator/clear-recents';
import { closeDecision } from '../../../packages/client/src/lib/illustrator/close-decision';
import { compareVersions } from '../../../packages/client/src/lib/illustrator/compare-versions';
import { createFromSpec } from '../../../packages/client/src/lib/illustrator/create-from-spec';
import { defaultAutosave } from '../../../packages/client/src/lib/illustrator/default-autosave';
import { documentFonts } from '../../../packages/client/src/lib/illustrator/document-fonts';
import { formatLength } from '../../../packages/client/src/lib/illustrator/format-length';
import { instantiateTemplate } from '../../../packages/client/src/lib/illustrator/instantiate-template';
import { intentPresets } from '../../../packages/client/src/lib/illustrator/intent-presets';
import type { DocumentSession } from '../../../packages/client/src/lib/illustrator/lifecycle';
import { replaceFont } from '../../../packages/client/src/lib/illustrator/lifecycle-replace-font';
import { makeRecoverySnapshot } from '../../../packages/client/src/lib/illustrator/make-recovery-snapshot';
import { makeUserTemplate } from '../../../packages/client/src/lib/illustrator/make-user-template';
import {
  createDocument,
  defaultAppearance,
} from '../../../packages/client/src/lib/illustrator/model';
import { normalizeNewDocumentSpec } from '../../../packages/client/src/lib/illustrator/normalize-new-document-spec';
import { parseLength } from '../../../packages/client/src/lib/illustrator/parse-length';
import { planSave } from '../../../packages/client/src/lib/illustrator/plan-save';
import { pointsToUnit } from '../../../packages/client/src/lib/illustrator/points-to-unit';
import { reconcileRecents } from '../../../packages/client/src/lib/illustrator/reconcile-recents';
import { recordRecent } from '../../../packages/client/src/lib/illustrator/record-recent';
import { recoveryOffer } from '../../../packages/client/src/lib/illustrator/recovery-offer';
import { removeRecent } from '../../../packages/client/src/lib/illustrator/remove-recent';
import { saveFilename } from '../../../packages/client/src/lib/illustrator/save-filename';
import { specFromPreset } from '../../../packages/client/src/lib/illustrator/spec-from-preset';
import { templateCategories } from '../../../packages/client/src/lib/illustrator/template-categories';
import { toggleRecentPin } from '../../../packages/client/src/lib/illustrator/toggle-recent-pin';
import { unitToPoints } from '../../../packages/client/src/lib/illustrator/unit-to-points';

const session = (over: Partial<DocumentSession> = {}): DocumentSession => ({
  documentId: 7,
  name: 'Poster',
  format: 'ai',
  readOnly: false,
  isCopy: false,
  dirty: true,
  ...over,
});

describe('units and new document', () => {
  test('unit conversions and length parsing', () => {
    expect(unitToPoints(25.4, 'mm')).toBeCloseTo(72);
    expect(pointsToUnit(72, 'in')).toBe(1);
    expect(unitToPoints(1, 'pica')).toBe(12);
    expect(parseLength('210mm')).toBeCloseTo(unitToPoints(210, 'mm'));
    expect(parseLength('1\'6"')).toBe(18 * 72);
    expect(parseLength('2ft 3in')).toBe(27 * 72);
    expect(parseLength('nonsense')).toBeNull();
    expect(formatLength(18 * 72, 'ft-in')).toBe(`1'6"`);
  });
  test('intent presets cover all five intents', () => {
    for (const intent of ['print', 'web', 'mobile', 'film-video', 'art-illustration'] as const)
      expect(intentPresets(intent).length).toBeGreaterThan(0);
    expect(intentPresets('print')[0]!.colorMode).toBe('cmyk');
    expect(intentPresets('web')[0]!.colorMode).toBe('rgb');
  });
  test('spec grid, orientation, linked bleed', () => {
    const doc = createFromSpec({
      name: 'Grid',
      width: 100,
      height: 200,
      unit: 'pt',
      orientation: 'landscape',
      artboardCount: 6,
      columns: 3,
      spacing: 10,
      colorMode: 'cmyk',
      rasterEffectsResolution: 300,
      previewMode: 'outline',
      bleed: { top: 9, right: 1, bottom: 1, left: 1 },
      bleedLinked: true,
    });
    expect(doc.artboards).toHaveLength(6);
    expect(doc.artboards[0]!.width).toBe(200); // landscape swaps
    expect(doc.artboards[1]!.x).toBe(210);
    expect(doc.artboards[3]!.y).toBe(110);
    expect(doc.bleed).toEqual({ top: 9, right: 9, bottom: 9, left: 9 });
    expect(doc.colorMode).toBe('cmyk');
    expect(doc.viewPrefs.outlinePreview).toBe(true);
  });
  test('spec normalisation clamps junk', () => {
    const spec = normalizeNewDocumentSpec({ artboardCount: 99999, width: -5 });
    expect(spec.artboardCount).toBe(1000);
    expect(spec.width).toBeGreaterThan(0);
    const preset = specFromPreset(intentPresets('print')[0]!);
    expect(preset.unit).toBe('mm');
    expect(createFromSpec(preset).artboards[0]!.width).toBeCloseTo(unitToPoints(210, 'mm'), 1);
  });
});

describe('templates and recents', () => {
  test('builtin gallery categories and instantiate isolation', () => {
    const templates = builtinTemplates();
    expect(templateCategories(templates)).toContain('Print');
    const doc = instantiateTemplate(templates[0]!, 'My poster');
    expect(doc.name).toBe('My poster');
    expect(doc.nodes.length).toBeGreaterThan(0);
    doc.nodes = [];
    expect(templates[0]!.document.nodes.length).toBeGreaterThan(0);
  });
  test('user template round-trip', () => {
    const source = createDocument('Brand sheet');
    const template = makeUserTemplate(source, 'Brand template');
    expect(template.builtin).toBe(false);
    expect(instantiateTemplate(template).name).toBe('Brand template');
  });
  test('recents pin/remove/clear/missing', () => {
    let recents = recordRecent([], { documentId: 1, name: 'A' }, 100);
    recents = recordRecent(recents, { documentId: 2, name: 'B' }, 200);
    recents = recordRecent(recents, { documentId: 1, name: 'A' }, 300);
    expect(recents.map((r) => r.name)).toEqual(['A', 'B']);
    recents = toggleRecentPin(recents, 1);
    expect(recents[0]!.name).toBe('B');
    expect(recents[0]!.pinned).toBe(true);
    recents = reconcileRecents(recents, [2]);
    expect(recents.find((r) => r.name === 'A')?.missing).toBe(true);
    expect(clearRecents(recents).map((r) => r.name)).toEqual(['B']);
    expect(removeRecent(recents, 0)).toHaveLength(1);
  });
});

describe('save, autosave, recovery, close, versions', () => {
  test('save plans by mode and session', () => {
    const doc = createDocument('Poster');
    expect(planSave(doc, session(), 'save').action).toBe('update');
    expect(planSave(doc, session({ documentId: null }), 'save').action).toBe('create');
    expect(planSave(doc, session({ isCopy: true }), 'save').action).toBe('create');
    expect(planSave(doc, session(), 'save-copy').action).toBe('download');
    expect(planSave(doc, session({ readOnly: true }), 'save').action).toBe('refused-read-only');
    const plan = planSave(doc, session(), 'save-as', { pdfCompatible: false }, 'New name');
    expect(plan.filename).toBe('New name.ai');
    expect(plan.notes.join(' ')).toContain('No PDF-compatible');
    expect(saveFilename('a/b:c', 'svg')).toBe('a-b-c.svg');
  });
  test('autosave due and recovery offer', () => {
    const settings = defaultAutosave();
    expect(autosaveDue(settings, session(), 0, 121_000)).toBe(true);
    expect(autosaveDue(settings, session({ dirty: false }), 0, 999_000)).toBe(false);
    expect(autosaveDue({ enabled: false, intervalSeconds: 10 }, session(), 0, 999_000)).toBe(false);
    const snapshot = makeRecoverySnapshot(createDocument('Crash'), 5000);
    expect(recoveryOffer(snapshot, 4000)?.name).toBe('Crash');
    expect(recoveryOffer(snapshot, 6000)).toBeNull();
    expect(closeDecision(session({ dirty: false }))).toBe('close');
    expect(closeDecision(session())).toBe('prompt-save');
    expect(closeDecision(session({ readOnly: true }))).toBe('prompt-read-only');
  });
  test('versions add and compare', () => {
    const before = createDocument('V');
    const after = createDocument('V2');
    after.nodes = [
      {
        kind: 'shape',
        id: 'shape-1',
        name: 'Box',
        shape: 'rect',
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        appearance: defaultAppearance(),
        visible: true,
        locked: false,
      },
    ];
    const versions = addVersion([], before, 'First', 1000);
    expect(versions[0]!.label).toBe('First');
    const diff = compareVersions(before, after);
    expect(diff.addedNames).toEqual(['Box']);
    expect(diff.nameChanged).toBe(true);
  });
});

describe('setup, profiles, fonts', () => {
  test('document setup applies bleed/grid/resolution', () => {
    const doc = applyDocumentSetup(createDocument('S'), {
      bleed: { top: 12, right: 1, bottom: 1, left: 1 },
      bleedLinked: true,
      rasterEffectsResolution: 150,
      transparencyGrid: { show: true, size: 8, light: '#fff', dark: '#ccc' },
    });
    expect(doc.bleed.right).toBe(12);
    expect(doc.rasterEffectsResolution).toBe(150);
    expect(doc.transparencyGrid.show).toBe(true);
  });
  test('assign keeps values, convert reports shifts', () => {
    const doc = createDocument('C');
    doc.swatches = [{ id: 's1', name: 'Neon', color: '#00ff00', kind: 'process', global: true }];
    const assigned = changeColourProfile(
      doc,
      { mode: 'cmyk', profile: 'Coated FOGRA39' },
      'assign',
    );
    expect(assigned.shifts).toHaveLength(0);
    expect(assigned.warning).toContain('Assigned');
    const converted = changeColourProfile(
      doc,
      { mode: 'cmyk', profile: 'Coated FOGRA39' },
      'convert',
    );
    expect(converted.document.colorMode).toBe('cmyk');
    expect(converted.warning).toContain('Converted');
  });
  test('document fonts, missing, find/replace', () => {
    const doc = createDocument('F');
    doc.nodes = [
      {
        kind: 'text',
        id: 't1',
        name: 'Headline',
        text: 'Hello',
        x: 0,
        y: 0,
        fontSize: 24,
        character: { fontFamily: 'Missing Sans' },
        appearance: defaultAppearance(),
        visible: true,
        locked: false,
      },
    ];
    const fonts = documentFonts(doc, ['Noto Sans']);
    expect(fonts[0]).toMatchObject({ family: 'Missing Sans', uses: 1, missing: true });
    const replaced = replaceFont(doc, 'Missing Sans', 'Noto Sans');
    expect(replaced.replaced).toBe(1);
    expect(documentFonts(replaced.document, ['Noto Sans'])[0]!.missing).toBe(false);
  });
});
