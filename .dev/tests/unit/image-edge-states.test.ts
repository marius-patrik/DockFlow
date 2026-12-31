import { describe, expect, test } from 'bun:test';
import {
  conflictPlan,
  diagnoseOpen,
  documentHealth,
  EDGE_CASES,
  edgeSummary,
  guardBrush,
  guardEdit,
  guardFilterOnLayer,
  guardSelection,
  historyEdge,
  jobRetryPlan,
  offlineQueuePlan,
  parsePsdHeader,
  saveFailurePlan,
  searchEdgeCases,
} from '@dockflow/plugin-image/functions/image-edge-states';
import { createDocument, savePsd } from '../../../packages/server/src/image-core';
import {
  conflictPlanForDocs,
  edgeProbe,
  healthReport,
  recoverOpen,
  verifyEdgeStates,
} from '../../../packages/server/src/image-edge-states';

describe('image edge-state catalogue (§39)', () => {
  test('cases cover the §39 surface, every case offers choices', () => {
    const ids = EDGE_CASES.map((c) => c.id);
    for (const id of [
      'corrupt-psd',
      'unsupported-feature',
      'missing-linked-file',
      'missing-font',
      'profile-mismatch',
      'disk-full-save',
      'disk-full-filter',
      'gpu-job-failure',
      'network-drop',
      'empty-document',
      'single-background',
      'locked-layer-edit',
      'empty-selection-op',
      'filter-empty-layer',
      'huge-brush',
      'one-pixel-document',
      'fully-transparent',
      'negative-32bit',
      'cmyk-400-ink',
      'undo-past-beginning',
      'redo-after-edit',
      'purge-then-history-brush',
      'concurrent-edit-conflict',
    ])
      expect(ids).toContain(id);
    expect(edgeSummary().cases).toBe(23);
    for (const edgeCase of EDGE_CASES) expect(edgeCase.choices.length).toBeGreaterThan(0);
    expect(searchEdgeCases('truncated').some((c) => c.id === 'corrupt-psd')).toBe(true);
    expect(searchEdgeCases('history').map((c) => c.id)).toEqual([
      'undo-past-beginning',
      'redo-after-edit',
      'purge-then-history-brush',
    ]);
  });

  test('PSD header validation + truncation diagnosis', async () => {
    const psd = await savePsd(await createDocument('probe', 16, 12));
    const header = parsePsdHeader(psd);
    expect('error' in header).toBe(false);
    if (!('error' in header)) {
      expect(header.width).toBe(16);
      expect(header.truncated).toBe(false);
    }
    const truncated = psd.subarray(0, Math.floor(psd.length * 0.9));
    expect(diagnoseOpen('probe.psd', truncated).verdict).toBe('open-recovered');
    expect(diagnoseOpen('probe.psd', psd).verdict).toBe('open');
    expect(diagnoseOpen('x.psd', Buffer.from('garbage bytes here')).verdict).toBe('refuse');
    expect(diagnoseOpen('x.png', new Uint8Array()).verdict).toBe('refuse');
  });

  test('recoverOpen salvages layers from a truncated PSD, refuses garbage', async () => {
    const psd = await savePsd(await createDocument('probe', 16, 12));
    const truncated = Buffer.from(psd.subarray(0, Math.floor(psd.length * 0.9)));
    const recovered = await recoverOpen('probe.psd', truncated);
    expect(recovered.doc).not.toBeNull();
    expect(recovered.salvaged).toBe('layers');
    expect(recovered.doc!.layers.length).toBeGreaterThan(0);
    expect(recovered.doc!.name).toContain('recovered');
    const refused = await recoverOpen('x.psd', Buffer.from('not a psd, honestly not'));
    expect(refused.doc).toBeNull();
    expect(refused.diagnosis.choices.length).toBeGreaterThan(0);
  });

  test('document health: empty, background, transparent, link, font, profile, ink, negatives', () => {
    const findings = documentHealth({
      name: 'probe',
      width: 1,
      height: 4,
      profile: 'adobe-rgb',
      workingProfile: 'srgb',
      knownFonts: ['Inter'],
      maxTotalInkPercent: 400,
      negativeSamples: 3,
      layers: [
        { id: 'a', name: 'Background', alphaCoverage: 0 },
        { id: 'b', name: 'Linked', placedLinked: true, alphaCoverage: 0 },
        { id: 'c', name: 'Title', fontFamily: 'Missing Font', alphaCoverage: 0 },
      ],
    });
    const ids = findings.map((f) => f.id);
    for (const id of [
      'one-pixel-document',
      'fully-transparent',
      'missing-linked-file',
      'missing-font',
      'profile-mismatch',
      'cmyk-ink-over-limit',
      'negative-32bit',
    ])
      expect(ids).toContain(id);
    expect(documentHealth({ name: 'e', width: 8, height: 8, layers: [] })[0]!.severity).toBe(
      'error',
    );
  });

  test('healthReport decodes real alpha coverage', async () => {
    const doc = await createDocument('tiny', 1, 1, { background: 'transparent' });
    const report = await healthReport(doc);
    const ids = report.findings.map((f) => f.id);
    expect(ids).toContain('one-pixel-document');
    expect(ids).toContain('fully-transparent');
    expect(report.layersChecked).toBe(doc.layers.length);
  });

  test('guards refuse with choices, never silently', () => {
    expect(guardEdit({ name: 'A', locked: true }).allowed).toBe(false);
    expect(guardEdit({ name: 'A' }).allowed).toBe(true);
    expect(guardSelection(null, 'Fill').choices[0]).toBe('Select all and retry');
    expect(guardSelection({ width: 4, height: 4 }, 'Fill').allowed).toBe(true);
    expect(guardFilterOnLayer({ name: 'L', alphaCoverage: 0 }).allowed).toBe(false);
    const brush = guardBrush(100000, { width: 800, height: 600 });
    expect(brush.allowed).toBe(false);
    expect(brush.adjusted).toBe(3200);
    expect(guardBrush(50, { width: 800, height: 600 }).allowed).toBe(true);
  });

  test('history edges, resource plans, offline queue', () => {
    expect(historyEdge({ action: 'undo', undoDepth: 0, redoDepth: 1 }).allowed).toBe(false);
    expect(historyEdge({ action: 'redo', undoDepth: 1, redoDepth: 0 }).allowed).toBe(false);
    expect(historyEdge({ action: 'new-edit', undoDepth: 1, redoDepth: 2 }).message).toContain(
      'clears',
    );
    expect(
      historyEdge({ action: 'history-brush', undoDepth: 0, redoDepth: 0, purged: true }).allowed,
    ).toBe(false);
    expect(saveFailurePlan('disk-full').lastGoodFilePreserved).toBe(true);
    expect(jobRetryPlan(0).delayMs).toBe(500);
    expect(jobRetryPlan(1).delayMs).toBe(1000);
    expect(jobRetryPlan(3).retry).toBe(false);
    const plan = offlineQueuePlan(
      [
        { id: '1', label: 'Stroke', baseRevision: 5 },
        { id: '2', label: 'Filter', baseRevision: 2 },
      ],
      5,
    );
    expect(plan.replayInOrder).toEqual(['1']);
    expect(plan.conflicts).toHaveLength(1);
  });

  test('conflict plan diffs layers and states what each choice loses', async () => {
    const plan = conflictPlan(
      [
        { id: 'a', name: 'Background', hash: '1' },
        { id: 'b', name: 'Mine', hash: '2' },
      ],
      [
        { id: 'a', name: 'Background', hash: '9' },
        { id: 'c', name: 'Theirs', hash: '3' },
      ],
    );
    expect(plan.changed).toEqual(['Background']);
    expect(plan.addedLocally).toEqual(['Mine']);
    expect(plan.addedRemotely).toEqual(['Theirs']);
    expect(plan.choices.map((c) => c.id)).toEqual([
      'keep-mine',
      'take-theirs',
      'keep-both',
      'merge-layers',
    ]);
    const local = await createDocument('local', 8, 8);
    const remote = structuredClone(local);
    expect(conflictPlanForDocs(local, remote).hasConflict).toBe(false);
  });

  test('verification probes all pass and are deterministic', async () => {
    const first = await verifyEdgeStates();
    expect(first.passed).toBe(first.total);
    expect(first.total).toBe(23);
    const single = await edgeProbe('corrupt-psd');
    expect(single.pass).toBe(true);
    await expect(edgeProbe('nope')).rejects.toThrow('Unknown edge case');
  });
});
