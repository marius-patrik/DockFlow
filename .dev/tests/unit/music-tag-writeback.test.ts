import { describe, expect, test } from 'bun:test';
import {
  planTagWriteback,
  summarizeTagWritebackOutcome,
  type TagWritebackCopy,
  tagWritebackUndoEdit,
} from '../../../plugins/music/functions/music-tag-writeback';

const serverCopy: TagWritebackCopy = {
  id: 'srv',
  kind: 'server',
  fileName: 'track.flac',
  sizeBytes: 20_000_000,
  hash: 'abc123',
};
const clientCopy: TagWritebackCopy = {
  id: 'dev',
  kind: 'client',
  fileName: 'track.mp3',
  sizeBytes: 8_000_000,
  hash: 'def456',
  deviceId: 'laptop',
  handlePermission: 'granted',
};

describe('music tag write-back (PLAN 36)', () => {
  test('diff: only changed fields, canonical order, tag keys, clearing counts', () => {
    const plan = planTagWriteback({
      current: { title: 'Old', artist: 'Same', genre: 'Rock', year: 2001 },
      desired: { genre: '', year: 2001, title: ' New ', artist: 'Same' },
      copies: [serverCopy],
    });
    expect(plan.refusal).toBeNull();
    expect(plan.changes).toEqual([
      { field: 'title', tagKey: 'title', from: 'Old', to: 'New' },
      { field: 'genre', tagKey: 'genre', from: 'Rock', to: '' },
    ]);
  });

  test('diff: unknown field and non-integer numeric refuse the whole edit by name', () => {
    const unknown = planTagWriteback({
      current: {},
      desired: { mood: 'calm' },
      copies: [serverCopy, clientCopy],
    });
    expect(unknown.refusal).toBe('unknown-field:mood');
    expect(unknown.changes).toEqual([]);
    expect(unknown.summary.blocked).toBe(2);
    expect(
      planTagWriteback({ current: {}, desired: { year: 'nineteen' }, copies: [serverCopy] })
        .refusal,
    ).toBe('invalid-field-value:year');
  });

  test('no changes is a noop on every copy, even read-only ones', () => {
    const plan = planTagWriteback({
      current: { title: 'Same' },
      desired: { title: 'Same' },
      copies: [serverCopy, { id: 'yt', kind: 'youtube' }],
    });
    expect(plan.summary).toEqual({ write: 0, noop: 2, blocked: 0, queueable: 0 });
    expect(plan.allWritable).toBe(true);
    expect(plan.anyWritable).toBe(false);
  });

  test('server copy: copy-on-write remux steps, undo repoints previous object', () => {
    const plan = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [serverCopy],
    });
    const copy = plan.copies[0];
    expect(copy?.status).toBe('write');
    expect(copy?.strategy).toBe('server-object-remux');
    expect(copy?.steps).toContain('remux-copy-on-write');
    expect(copy?.steps.at(-1)).toBe('repoint-track-location');
    expect(copy?.undo).toEqual({
      strategy: 'repoint-previous-object',
      restoreFields: { album: 'A' },
      previousHash: 'abc123',
      previousSizeBytes: 20_000_000,
    });
    expect(copy?.verify).toEqual({ fields: { album: 'B' }, probeAudio: true });
  });

  test('client copy: transient remux then handle write, undo rewrites previous tags', () => {
    const plan = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [clientCopy],
      context: { thisDeviceId: 'laptop' },
    });
    const copy = plan.copies[0];
    expect(copy?.strategy).toBe('client-handle-write');
    expect(copy?.steps).toEqual([
      'snapshot-undo',
      'upload-transient-for-remux',
      'remux-copy-on-write',
      'download-written-bytes',
      'write-via-file-handle',
      'probe-written-file',
      'verify-tags',
      'update-manifest',
      'discard-transient',
    ]);
    expect(copy?.undo?.strategy).toBe('rewrite-previous-tags');
  });

  test('client copy: ungranted handle asks permission first, denied blocks', () => {
    const prompt = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [{ ...clientCopy, handlePermission: 'prompt' }],
    });
    expect(prompt.copies[0]?.steps[0]).toBe('request-readwrite-permission');
    const denied = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [{ ...clientCopy, handlePermission: 'denied' }],
    });
    expect(denied.copies[0]?.refusal).toBe('permission-denied');
    expect(denied.copies[0]?.queueable).toBe(false);
  });

  test('blocked copies refuse by name; offline and unreachable are queueable', () => {
    const plan = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [
        { id: 'remote', kind: 'remote', fileName: 'x.mp3' },
        { id: 'relay', kind: 'relay', fileName: 'x.mp3' },
        { id: 'gone', kind: 'server', fileName: 'x.flac', availability: 'missing' },
        { id: 'odd', kind: 'server', fileName: 'x.xyz' },
        { ...clientCopy, id: 'other-device' },
      ],
      context: { thisDeviceId: 'desktop' },
    });
    expect(plan.copies.map((copy) => copy.refusal)).toEqual([
      'read-only-copy',
      'read-only-copy',
      'copy-missing',
      'unsupported-container',
      'device-offline',
    ]);
    expect(plan.copies.at(-1)?.queueable).toBe(true);
    expect(plan.summary).toEqual({ write: 0, noop: 0, blocked: 5, queueable: 1 });

    const unreachable = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [clientCopy, serverCopy],
      context: { thisDeviceId: 'laptop', serverReachable: false },
    });
    expect(unreachable.copies[0]?.refusal).toBe('server-unreachable');
    expect(unreachable.copies[0]?.queueable).toBe(true);
    // The server copy itself needs no client-side reachability.
    expect(unreachable.copies[1]?.status).toBe('write');
  });

  test('stale snapshot (hash, size or mtime moved on) blocks the write', () => {
    for (const copy of [
      { ...serverCopy, expectedHash: 'older' },
      { ...serverCopy, expectedSizeBytes: 19_000_000 },
      { ...serverCopy, mtimeMs: 2000, expectedMtimeMs: 1000 },
    ]) {
      const plan = planTagWriteback({
        current: { album: 'A' },
        desired: { album: 'B' },
        copies: [copy],
      });
      expect(plan.copies[0]?.refusal).toBe('stale-file');
    }
    const fresh = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [{ ...serverCopy, expectedHash: 'abc123', expectedSizeBytes: 20_000_000 }],
    });
    expect(fresh.copies[0]?.status).toBe('write');
  });

  test('undo edit round-trips: planning it restores exactly the changed fields', () => {
    const edits = [
      { current: { title: 'A', year: 1999 }, desired: { title: 'B', year: 2000, genre: 'Jazz' } },
      { current: { lyrics: 'la' }, desired: { lyrics: null } },
      { current: {}, desired: { isrc: 'CZXXX2600001', trackNo: 3 } },
    ];
    for (const edit of edits) {
      const plan = planTagWriteback({ ...edit, copies: [serverCopy, clientCopy] });
      const undo = tagWritebackUndoEdit(plan);
      const undoPlan = planTagWriteback({ ...undo, copies: [serverCopy, clientCopy] });
      expect(undoPlan.changes.map((change) => [change.field, change.from, change.to])).toEqual(
        plan.changes.map((change) => [change.field, change.to, change.from]),
      );
      expect(undoPlan.summary.write).toBe(2);
    }
  });

  test('outcome: complete, partial, failed and noop stay honest', () => {
    const plan = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'B' },
      copies: [serverCopy, clientCopy, { id: 'remote', kind: 'remote', fileName: 'x.mp3' }],
    });
    const complete = summarizeTagWritebackOutcome(plan, [
      { copyId: 'srv', outcome: 'written' },
      { copyId: 'dev', outcome: 'written' },
    ]);
    expect(complete.state).toBe('complete');
    expect(complete.blocked).toEqual(['remote']);
    expect(complete.undoAvailable).toBe(true);

    const partial = summarizeTagWritebackOutcome(plan, [
      { copyId: 'srv', outcome: 'written' },
      { copyId: 'dev', outcome: 'failed' },
      { copyId: 'nope', outcome: 'written' },
    ]);
    expect(partial.state).toBe('partial');
    expect(partial.unknownCopyIds).toEqual(['nope']);

    const failed = summarizeTagWritebackOutcome(plan, [
      { copyId: 'srv', outcome: 'failed' },
      { copyId: 'dev', outcome: 'skipped' },
    ]);
    expect(failed.state).toBe('failed');
    expect(failed.undoAvailable).toBe(false);

    const noopPlan = planTagWriteback({
      current: { album: 'A' },
      desired: { album: 'A' },
      copies: [serverCopy],
    });
    expect(summarizeTagWritebackOutcome(noopPlan, []).state).toBe('noop');
  });
});
