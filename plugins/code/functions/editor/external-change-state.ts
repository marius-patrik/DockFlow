/**
 * External-change verdict for an open editor file (UX §20 Code editor,
 * TODO row 57). `baseline` is the disk content the editor last agreed
 * with (load, save, reload, or keep-mine); `disk` is the latest read;
 * `draft` is the unsaved buffer, or null when untouched.
 *
 * - clean: buffer matches disk.
 * - dirty: only the buffer moved; saving is safe.
 * - external: only disk moved; adopting it loses nothing.
 * - converged: both moved to the same content; nothing to resolve.
 * - conflict: both moved apart; saving would silently overwrite the
 *   external change, so the user chooses reload / keep mine / compare.
 */
export type ExternalChangeState = 'clean' | 'dirty' | 'external' | 'converged' | 'conflict';

export function externalChangeState(input: {
  baseline: string;
  disk: string;
  draft: string | null;
}): ExternalChangeState {
  const { baseline, disk, draft } = input;
  const buffer = draft ?? baseline;
  if (buffer === disk) return disk === baseline ? 'clean' : 'converged';
  if (disk === baseline) return 'dirty';
  if (buffer === baseline) return 'external';
  return 'conflict';
}
