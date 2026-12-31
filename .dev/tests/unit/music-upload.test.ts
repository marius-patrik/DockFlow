import { describe, expect, test } from 'bun:test';
import { createUploadSession } from '../../../packages/client/src/lib/create-upload-session';
import {
  MAX_UPLOAD_CHUNK_BYTES,
  MIN_UPLOAD_CHUNK_BYTES,
} from '../../../packages/client/src/lib/music-upload';
import { planChunkedUpload } from '../../../packages/client/src/lib/music-upload-plan-chunked-upload';
import { transitionUploadSession } from '../../../packages/client/src/lib/transition-upload-session';
import { uploadProgress } from '../../../packages/client/src/lib/upload-progress';

describe('music chunked upload (PLAN 68)', () => {
  test('plan: chunks cover the file exactly, last chunk short', () => {
    const plan = planChunkedUpload({ sizeBytes: 10 * 1024 * 1024, chunkBytes: 4 * 1024 * 1024 });
    expect(plan.refusal).toBeNull();
    expect(plan.chunkCount).toBe(3);
    expect(plan.chunks.map((chunk) => chunk.length)).toEqual([
      4 * 1024 * 1024,
      4 * 1024 * 1024,
      2 * 1024 * 1024,
    ]);
    expect(plan.chunks[2]?.offset).toBe(8 * 1024 * 1024);
  });

  test('plan: chunk size clamps, invalid size and chunk flood refuse by name', () => {
    expect(planChunkedUpload({ sizeBytes: 1000, chunkBytes: 1 }).chunkBytes).toBe(
      MIN_UPLOAD_CHUNK_BYTES,
    );
    expect(planChunkedUpload({ sizeBytes: 1000, chunkBytes: 10 ** 12 }).chunkBytes).toBe(
      MAX_UPLOAD_CHUNK_BYTES,
    );
    expect(planChunkedUpload({ sizeBytes: 0 }).refusal).toBe('invalid-size');
    expect(planChunkedUpload({ sizeBytes: Number.NaN }).refusal).toBe('invalid-size');
    expect(
      planChunkedUpload({ sizeBytes: 10 ** 13, chunkBytes: MIN_UPLOAD_CHUNK_BYTES }).refusal,
    ).toBe('too-many-chunks');
  });

  test('plan: hash already on the server dedupes to zero chunks', () => {
    const plan = planChunkedUpload({
      sizeBytes: 5_000_000,
      hash: 'ABC123',
      existingHashes: ['abc123'],
    });
    expect(plan.deduped).toBe(true);
    expect(plan.chunks).toEqual([]);
    expect(createUploadSession(plan).state).toBe('complete');
    expect(uploadProgress(plan, []).percent).toBe(100);
  });

  test('progress: resume accounting reports missing, unknown and next chunk', () => {
    const plan = planChunkedUpload({ sizeBytes: 300, chunkBytes: MIN_UPLOAD_CHUNK_BYTES });
    const big = planChunkedUpload({
      sizeBytes: 3 * MIN_UPLOAD_CHUNK_BYTES,
      chunkBytes: MIN_UPLOAD_CHUNK_BYTES,
    });
    expect(plan.chunkCount).toBe(1);
    const progress = uploadProgress(big, [2, 0, 0, 99]);
    expect(progress.receivedIndexes).toEqual([0, 2]);
    expect(progress.missingIndexes).toEqual([1]);
    expect(progress.unknownIndexes).toEqual([99]);
    expect(progress.nextIndex).toBe(1);
    expect(progress.percent).toBe(66.7);
    expect(progress.complete).toBe(false);
  });

  test('session: start, ack to completion, terminal refusals by name', () => {
    const plan = planChunkedUpload({
      sizeBytes: 2 * MIN_UPLOAD_CHUNK_BYTES,
      chunkBytes: MIN_UPLOAD_CHUNK_BYTES,
    });
    let session = createUploadSession(plan);
    expect(transitionUploadSession(session, { type: 'pause' }).refusal).toBe('not-uploading');
    session = transitionUploadSession(session, { type: 'start' }).session;
    const acked = transitionUploadSession(session, { type: 'ack', indexes: [1] });
    expect(acked.refusal).toBeNull();
    expect(acked.progress.nextIndex).toBe(0);
    const done = transitionUploadSession(acked.session, { type: 'ack', indexes: [0] });
    expect(done.session.state).toBe('complete');
    expect(done.progress.percent).toBe(100);
    expect(transitionUploadSession(done.session, { type: 'cancel' }).refusal).toBe(
      'session-terminal',
    );
  });

  test('session: pause/resume/cancel and fail carry state, inputs unmutated', () => {
    const plan = planChunkedUpload({
      sizeBytes: 2 * MIN_UPLOAD_CHUNK_BYTES,
      chunkBytes: MIN_UPLOAD_CHUNK_BYTES,
    });
    const started = transitionUploadSession(createUploadSession(plan), { type: 'start' }).session;
    const paused = transitionUploadSession(started, { type: 'pause' });
    expect(paused.session.state).toBe('paused');
    expect(transitionUploadSession(paused.session, { type: 'ack', indexes: [0] }).refusal).toBe(
      'not-uploading',
    );
    const resumed = transitionUploadSession(paused.session, { type: 'resume' });
    expect(resumed.session.state).toBe('uploading');
    const failed = transitionUploadSession(resumed.session, {
      type: 'fail',
      reason: 'network-lost',
    });
    expect(failed.session).toMatchObject({ state: 'failed', failure: 'network-lost' });
    const cancelled = transitionUploadSession(started, { type: 'cancel' });
    expect(cancelled.session.state).toBe('cancelled');
    expect(started.state).toBe('uploading');
  });
});
