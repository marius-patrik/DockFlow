import { describe, expect, test } from 'bun:test';
import { decidePreviewOpen, keepPreviewOpen } from '../../../src/lib/preview-tabs';

const base = {
  enabled: true,
  permanent: false,
  currentPreview: null as string | null,
  path: 'src/a.ts',
  previewDirty: false,
  alreadyOpen: false,
};

describe('preview tabs', () => {
  test('first preview open takes the slot, closes nothing', () => {
    expect(decidePreviewOpen(base)).toEqual({ preview: 'src/a.ts', closePreview: null });
  });

  test('next preview replaces the previous clean preview', () => {
    expect(decidePreviewOpen({ ...base, currentPreview: 'src/old.ts' })).toEqual({
      preview: 'src/a.ts',
      closePreview: 'src/old.ts',
    });
  });

  test('dirty preview is never auto-closed', () => {
    expect(
      decidePreviewOpen({ ...base, currentPreview: 'src/old.ts', previewDirty: true }),
    ).toEqual({ preview: 'src/a.ts', closePreview: null });
  });

  test('permanent open of the preview file keeps it open', () => {
    expect(decidePreviewOpen({ ...base, permanent: true, currentPreview: 'src/a.ts' })).toEqual({
      preview: null,
      closePreview: null,
    });
  });

  test('permanent open of another file leaves the preview alone', () => {
    expect(decidePreviewOpen({ ...base, permanent: true, currentPreview: 'src/old.ts' })).toEqual({
      preview: 'src/old.ts',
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
    expect(decidePreviewOpen({ ...base, alreadyOpen: true, currentPreview: 'src/old.ts' })).toEqual(
      { preview: 'src/old.ts', closePreview: null },
    );
  });

  test('keepPreviewOpen only clears a matching preview', () => {
    expect(keepPreviewOpen('src/a.ts', 'src/a.ts')).toBeNull();
    expect(keepPreviewOpen('src/a.ts', 'src/b.ts')).toBe('src/a.ts');
    expect(keepPreviewOpen(null, 'src/a.ts')).toBeNull();
  });
});
