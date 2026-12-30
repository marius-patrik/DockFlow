import type { CompareVerdict } from './ci-changes';
import { isDocsOnly } from './is-docs-only';

/**
 * Pure verdict from a compare result. `files` is null when the file
 * list is unusable (300+ cap); `status` is null when the compare
 * itself failed. Behind/diverged wins over docs-only: the diff of a
 * diverged head is not the change that would land.
 */
export function classifyCompare(input: {
  eventName: string | undefined;
  status: string | null;
  files: string[] | null;
  symlink: boolean;
}): CompareVerdict {
  const { eventName, status, files, symlink } = input;
  if (status === null) return { docsOnly: false, behind: false, reason: 'compare unavailable' };
  if (status === 'behind' || status === 'diverged') {
    if (eventName !== 'pull_request')
      return { docsOnly: false, behind: false, reason: `${status} on ${eventName}: full CI` };
    return {
      docsOnly: false,
      behind: true,
      reason: `head does not contain base tip (${status}): heavy shards skip, Up-to-date blocks merge`,
    };
  }
  if (status !== 'ahead' && status !== 'identical')
    return { docsOnly: false, behind: false, reason: `unknown compare status ${status}` };
  if (files === null)
    return { docsOnly: false, behind: false, reason: '300+ files (compare API cap)' };
  if (!isDocsOnly(files))
    return {
      docsOnly: false,
      behind: false,
      reason: `${files.length} changed file(s), not all Markdown`,
    };
  if (symlink)
    return { docsOnly: false, behind: false, reason: 'changed Markdown includes a symlink' };
  return {
    docsOnly: true,
    behind: false,
    reason: `${files.length} Markdown file(s) only: ${files.join(', ')}`,
  };
}
