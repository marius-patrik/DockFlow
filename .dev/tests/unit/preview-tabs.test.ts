import { describe, expect, test } from 'bun:test';
import { decidePreviewOpen } from '../../../packages/client/src/lib/decide-preview-open';
import { keepPreviewOpen } from '../../../packages/client/src/lib/keep-preview-open';

const base = {
  enabled: true,
  permanent: false,
  currentPreview: null as string | null,
  path: 'packages/client/src/a.ts',
  previewDirty: false,
  alreadyOpen: false,
};

describe('preview tabs', () => {
  test('first preview open takes the slot, closes nothing', () => {
    expect(decidePreviewOpen(base)).toEqual({
      preview: 'packages/client/src/a.ts',
      closePreview: null,
    });
  });

  test('next preview replaces the previous clean preview', () => {
    expect(decidePreviewOpen({ ...base, currentPreview: 'packages/client/src/old.ts' })).toEqual({
      preview: 'packages/client/src/a.ts',
      closePreview: 'packages/client/src/old.ts',
    });
  });

  test('dirty preview is never auto-closed', () => {
    expect(
      decidePreviewOpen({
        ...base,
        currentPreview: 'packages/client/src/old.ts',
        previewDirty: true,
      }),
    ).toEqual({ preview: 'packages/client/src/a.ts', closePreview: null });
  });

  test('permanent open of the preview file keeps it open', () => {
    expect(
      decidePreviewOpen({ ...base, permanent: true, currentPreview: 'packages/client/src/a.ts' }),
    ).toEqual({
      preview: null,
      closePreview: null,
    });
  });

  test('permanent open of another file leaves the preview alone', () => {
    expect(
      decidePreviewOpen({ ...base, permanent: true, currentPreview: 'packages/client/src/old.ts' }),
    ).toEqual({
      preview: 'packages/client/src/old.ts',
      closePreview: null,
    });
  });

  test('disabled setting never creates a preview', () => {
    expect(decidePreviewOpen({ ...base, enabled: false })).toEqual({
      preview: null,
      closePreview: null,
    });
  });

  test('focusing an already-open permanent tab keeps current preview', () => {
    expect(
      decidePreviewOpen({
        ...base,
        alreadyOpen: true,
        currentPreview: 'packages/client/src/old.ts',
      }),
    ).toEqual({ preview: 'packages/client/src/old.ts', closePreview: null });
  });

  test('keepPreviewOpen only clears a matching preview', () => {
    expect(keepPreviewOpen('packages/client/src/a.ts', 'packages/client/src/a.ts')).toBeNull();
    expect(keepPreviewOpen('packages/client/src/a.ts', 'packages/client/src/b.ts')).toBe(
      'packages/client/src/a.ts',
    );
    expect(keepPreviewOpen(null, 'packages/client/src/a.ts')).toBeNull();
  });
});
