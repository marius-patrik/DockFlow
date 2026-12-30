import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { SAMPLE_WORKSPACE_DIR } from './build-sample-files';
import type { SampleMarker } from './sample-marker';

export function parseSampleMarker(raw: string | null): SampleMarker | null {
  if (!raw) return null;
  // Legacy marker: the bare folder name.
  if (raw === SAMPLE_WORKSPACE_DIR) {
    return { dir: SAMPLE_WORKSPACE_DIR, conversationId: null, tableCreated: false };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SampleMarker>;
    if (parsed.dir !== SAMPLE_WORKSPACE_DIR) return null;
    return {
      dir: SAMPLE_WORKSPACE_DIR,
      conversationId:
        typeof parsed.conversationId === 'number' && Number.isInteger(parsed.conversationId)
          ? parsed.conversationId
          : null,
      tableCreated: parsed.tableCreated === true,
    };
  } catch (error) {
    ignoreCaughtError(
      'parse sample workspace marker',
      error,
      'a corrupt marker reads as no sample workspace',
    );
    return null;
  }
}
