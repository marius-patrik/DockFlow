import { normalizeFileState } from './normalize-file-state';
import { normalizeSnapshot } from './normalize-snapshot';
import { type FileState, MAX_FILE_STATES, type VideoStateExport } from './video-session';

export function exportVideoState(input: {
  session: unknown;
  fileStates?: Record<string, unknown> | undefined;
  preferences?: Record<string, unknown> | undefined;
  now: number;
}): VideoStateExport {
  const fileStates: Record<string, FileState> = {};
  for (const [key, value] of Object.entries(input.fileStates ?? {}).slice(0, MAX_FILE_STATES))
    fileStates[key] = normalizeFileState(value);
  return {
    version: 1,
    exportedAt: input.now,
    session: normalizeSnapshot(input.session),
    fileStates,
    preferences: input.preferences ?? {},
  };
}
