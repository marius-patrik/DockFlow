import { normalizeComment } from './normalize-comment';
import { normalizeRevision } from './normalize-revision';
import {
  PRINT_WHAT_TITLES,
  type PrintWhat,
  type PrintWhatContent,
  type PrintWhatData,
} from './printing';

/** Printable listing for Word's "Print what" choices. */
export function printWhatContent(what: PrintWhat, data: PrintWhatData = {}): PrintWhatContent {
  const lines: string[] = [];
  if (what === 'properties') {
    for (const [key, value] of Object.entries(data.properties ?? {})) {
      if (value !== undefined && value !== '') lines.push(`${key}: ${value}`);
    }
    if (!lines.length) lines.push('(no document properties set)');
  } else if (what === 'tracked-changes') {
    for (const raw of data.revisions ?? []) {
      const rev = normalizeRevision(raw);
      const when = new Date(rev.createdAt).toISOString().slice(0, 10);
      lines.push(
        `${rev.kind} · ${rev.author} · ${when} · "${rev.text}"${rev.detail ? ` (${rev.detail})` : ''}`,
      );
    }
    for (const raw of data.comments ?? []) {
      const comment = normalizeComment(raw);
      lines.push(
        `comment · ${comment.author} · ${comment.resolved ? 'resolved' : 'open'} · "${comment.quote}" — ${comment.body}`,
      );
    }
    if (!lines.length) lines.push('(no tracked changes or comments)');
  } else if (what === 'styles') {
    for (const style of [...(data.styles ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
      lines.push(
        `${style.name}${style.kind ? ` (${style.kind})` : ''}${style.basedOn ? ` — based on ${style.basedOn}` : ''}`,
      );
    }
    if (!lines.length) lines.push('(no styles in use)');
  } else if (what === 'autotext') {
    for (const entry of [...(data.autoText ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
      lines.push(`${entry.name}: ${entry.text}`);
    }
    if (!lines.length) lines.push('(no AutoText entries)');
  } else if (what === 'key-assignments') {
    for (const entry of [...(data.keyAssignments ?? [])].sort((a, b) =>
      a.keys.localeCompare(b.keys),
    )) {
      lines.push(`${entry.keys} — ${entry.command}`);
    }
    if (!lines.length) lines.push('(no key assignments)');
  }
  return { what, title: PRINT_WHAT_TITLES[what], lines };
}
