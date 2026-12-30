import { describe, expect, test } from 'bun:test';
import { applyFeatureEdit } from '../../../packages/client/src/lib/cad/apply-feature-edit';
import { capturePosition } from '../../../packages/client/src/lib/cad/capture-position';
import { convertDirectToParametric } from '../../../packages/client/src/lib/cad/convert-direct-to-parametric';
import { deletePreview } from '../../../packages/client/src/lib/cad/delete-preview';
import { featureDependencies } from '../../../packages/client/src/lib/cad/feature-dependencies';
import { featureEditFields } from '../../../packages/client/src/lib/cad/feature-edit-fields';
import { insertConfiguredInstance } from '../../../packages/client/src/lib/cad/insert-configured-instance';
import { lostReferences } from '../../../packages/client/src/lib/cad/lost-references';
import { reorderFeature } from '../../../packages/client/src/lib/cad/reorder-feature';
import { repairReference } from '../../../packages/client/src/lib/cad/repair-reference';
import { setHistoryCapture } from '../../../packages/client/src/lib/cad/set-history-capture';
import { syncLinkedParameters } from '../../../packages/client/src/lib/cad/sync-linked-parameters';
import { timelineEntries } from '../../../packages/client/src/lib/cad/timeline-entries';
import type { CadDesign } from '../../../packages/client/src/lib/cad-types';

const design = (): CadDesign =>
  ({
    version: 1,
    units: 'mm',
    parameters: [
      { name: 'width', value: 10, link: { source: 'Sheet1', cell: 'A1' } },
      { name: 'depth', value: 5, componentId: 'inst-1' },
    ],
    configurations: [
      {
        id: 'cfg-1',
        name: 'Large',
        parameterValues: { width: 20 },
        componentChoices: { 'inst-1': 'def-2' },
        materialId: 'steel',
      },
    ],
    componentDefinitions: [
      { id: 'def-1', name: 'Block' },
      { id: 'def-2', name: 'Block XL', deriveFeatureIds: ['ext-1'] },
    ],
    components: [
      {
        id: 'inst-1',
        name: 'Block:1',
        definitionId: 'def-2',
        transform: { translation: [1, 2, 3], rotation: [0, 0, 0] },
      },
    ],
    features: [
      { id: 'sk-1', kind: 'sketch', name: 'Sketch1', plane: 'XY', entities: [] },
      {
        id: 'ext-1',
        kind: 'extrude',
        name: 'Extrude1',
        sketchId: 'sk-1',
        distance: 10,
        direction: [0, 0, 1],
      },
      { id: 'fil-1', kind: 'fillet', name: 'Fillet1', radius: 2 },
    ],
  }) as unknown as CadDesign;

describe('cad history depth (slice 34)', () => {
  test('dependencies scan stored inputs', () => {
    expect(featureDependencies(design())['ext-1']).toEqual(['sk-1']);
    expect(featureDependencies(design())['sk-1']).toEqual([]);
  });

  test('reorder is dependency-checked both ways', () => {
    const moved = reorderFeature(design(), 'fil-1', 0);
    expect(moved.document.features.map((f) => f.id)).toEqual(['fil-1', 'sk-1', 'ext-1']);
    expect(() => reorderFeature(design(), 'sk-1', 2)).toThrow(/depends on/);
    expect(() => reorderFeature(design(), 'ext-1', 0)).toThrow(/depends on/);
  });

  test('delete preview reports heals and dependents', () => {
    const preview = deletePreview(design(), 'sk-1');
    expect(preview.dependents).toEqual(['Extrude1']);
    expect(preview.healed.join(' ')).toContain('suppressed');
  });

  test('edit fields round-trip stored inputs', () => {
    const fields = featureEditFields(design().features[1]!);
    expect(fields.find((f) => f.field === 'distance')?.value).toBe(10);
    const edited = applyFeatureEdit(design(), 'ext-1', { distance: 25, direction: [0, 1, 0] });
    expect(edited.changed.sort()).toEqual(['direction', 'distance']);
    expect(() => applyFeatureEdit(design(), 'ext-1', { bogus: 1 })).toThrow(/not an editable/);
    expect(() => applyFeatureEdit(design(), 'ext-1', { distance: Number.NaN })).toThrow(/finite/);
  });

  test('lost references list and re-pick', () => {
    const broken = design();
    (broken.features[1] as unknown as Record<string, unknown>).sketchId = 'gone';
    expect(lostReferences(broken)).toEqual([
      { featureId: 'ext-1', featureName: 'Extrude1', field: 'sketchId', missingId: 'gone' },
    ]);
    const repaired = repairReference(broken, 'ext-1', 'sketchId', 'sk-1');
    expect(lostReferences(repaired.document)).toEqual([]);
    expect(() => repairReference(broken, 'ext-1', 'sketchId', 'nope')).toThrow(/not an existing/);
  });

  test('per-component timeline, capture, base feature', () => {
    const captured = capturePosition(design(), 'inst-1', 'cap-1', 'Capture1');
    expect(captured.capture.transform.translation).toEqual([1, 2, 3]);
    const root = timelineEntries(captured.document);
    expect(root.map((e) => e.kind)).toContain('capture');
    const scoped = timelineEntries(captured.document, 'inst-1');
    expect(scoped.map((e) => e.id)).toEqual(['ext-1', 'cap-1']);
  });

  test('capture toggle and direct-to-parametric conversion', () => {
    expect(setHistoryCapture(design(), false).mode).toBe('direct');
    const converted = convertDirectToParametric({ ...design(), historyCapture: false });
    expect(converted.document.historyCapture).toBe(true);
    expect(converted.document.timelineMarker).toBe(3);
    expect(timelineEntries(converted.document)[0]!.kind).toBe('base');
  });

  test('insert configured instance carries variant', () => {
    const inserted = insertConfiguredInstance(design(), 'cfg-1', 'inst-2', 'Block:2');
    const instance = inserted.document.components?.find((c) => c.id === 'inst-2');
    expect(instance?.definitionId).toBe('def-2');
    expect(instance?.configurationId).toBe('cfg-1');
  });

  test('linked parameters sync from sheet values', () => {
    const synced = syncLinkedParameters(design(), { 'Sheet1!A1': 42 });
    expect(synced.updated).toEqual(['width']);
    expect(synced.document.parameters![0]!.value).toBe(42);
    expect(syncLinkedParameters(design(), {}).missing).toEqual(['width (Sheet1!A1)']);
  });
});
