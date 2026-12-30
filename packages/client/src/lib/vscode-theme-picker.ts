/**
 * VS Code theme picker with live preview (parity §17): the session
 * behind Ctrl+K Ctrl+T and the icon-theme / product-icon-theme
 * pickers. Opening a picker remembers the theme in effect;
 * highlighting an entry previews it live without persisting;
 * committing applies the highlighted entry; cancelling reverts to
 * the theme that was in effect on open. Pure, shared client/server;
 * rendering the picker surface itself remains.
 *
 * Fail-closed with named issues: an empty entry list, a duplicate
 * id, a current/highlighted id that is not an entry, or acting on a
 * closed session is reported by name and leaves the session
 * unchanged, never silently coerced.
 */

import { VSCODE_BUNDLED_THEMES } from '@dockflow/plugin-code/functions/vscode-theme-catalogue';

export type ThemePickerKind = 'color' | 'fileIcon' | 'productIcon';

export interface ThemePickerEntry {
  /** Theme id as stored in the matching workbench setting. */
  id: string;
  label: string;
}

export interface ThemePickerIssue {
  code:
    | 'empty-entries'
    | 'duplicate-id'
    | 'unknown-current'
    | 'unknown-highlight'
    | 'session-closed';
  message: string;
  id?: string | undefined;
}

export interface ThemePickerSession {
  kind: ThemePickerKind;
  entries: ThemePickerEntry[];
  /** Theme in effect when the picker opened; cancel reverts to it. */
  originalId: string;
  /** Entry under the cursor; this is what live preview shows. */
  highlightedId: string;
  /** Set on commit; null while open and after cancel. */
  committedId: string | null;
  closed: boolean;
  issues: ThemePickerIssue[];
}

/** Bundled picker entries per kind, in VS Code's picker order. */
export function bundledThemePickerEntries(kind: ThemePickerKind): ThemePickerEntry[] {
  if (kind === 'color') {
    return VSCODE_BUNDLED_THEMES.map((theme) => ({ id: theme.id, label: theme.label }));
  }
  if (kind === 'fileIcon') {
    return [
      { id: 'vs-seti', label: 'Seti (Visual Studio Code)' },
      { id: 'vs-minimal', label: 'Minimal (Visual Studio Code)' },
      { id: 'none', label: 'None' },
    ];
  }
  return [{ id: 'default', label: 'Default' }];
}

/** Open a picker session on `currentId`, highlighting it. */
export function openThemePicker(
  kind: ThemePickerKind,
  entries: ThemePickerEntry[],
  currentId: string,
): ThemePickerSession {
  const issues: ThemePickerIssue[] = [];
  const seen = new Set<string>();
  const deduped: ThemePickerEntry[] = [];
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate picker entry id: ${entry.id}`,
        id: entry.id,
      });
      continue;
    }
    seen.add(entry.id);
    deduped.push(entry);
  }
  if (deduped.length === 0) {
    issues.push({ code: 'empty-entries', message: 'Theme picker has no entries' });
  }
  const known = deduped.some((entry) => entry.id === currentId);
  if (!known && deduped.length > 0) {
    issues.push({
      code: 'unknown-current',
      message: `Current theme is not a picker entry: ${currentId}`,
      id: currentId,
    });
  }
  const first = deduped[0];
  const highlightedId = known ? currentId : (first?.id ?? currentId);
  return {
    kind,
    entries: deduped,
    originalId: currentId,
    highlightedId,
    committedId: null,
    closed: deduped.length === 0,
    issues,
  };
}

function refuse(session: ThemePickerSession, issue: ThemePickerIssue): ThemePickerSession {
  return { ...session, issues: [...session.issues, issue] };
}

/** Highlight (and therefore live-preview) an entry by id. */
export function highlightTheme(session: ThemePickerSession, id: string): ThemePickerSession {
  if (session.closed) {
    return refuse(session, {
      code: 'session-closed',
      message: 'Theme picker session is already closed',
      id,
    });
  }
  if (!session.entries.some((entry) => entry.id === id)) {
    return refuse(session, {
      code: 'unknown-highlight',
      message: `Highlighted theme is not a picker entry: ${id}`,
      id,
    });
  }
  return { ...session, highlightedId: id };
}

/** Move the highlight by `delta` entries, wrapping at both ends. */
export function moveThemeHighlight(session: ThemePickerSession, delta: number): ThemePickerSession {
  if (session.closed || session.entries.length === 0) {
    return refuse(session, {
      code: 'session-closed',
      message: 'Theme picker session is already closed',
    });
  }
  const index = session.entries.findIndex((entry) => entry.id === session.highlightedId);
  const count = session.entries.length;
  const next = session.entries[(((index + delta) % count) + count) % count];
  return next ? { ...session, highlightedId: next.id } : session;
}

/**
 * Entries matching a type-ahead query (case-insensitive substring of
 * label or id), picker order preserved; empty query matches all.
 */
export function filterThemePickerEntries(
  entries: ThemePickerEntry[],
  query: string,
): ThemePickerEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...entries];
  return entries.filter(
    (entry) =>
      entry.label.toLowerCase().includes(needle) || entry.id.toLowerCase().includes(needle),
  );
}

/** Commit: apply the highlighted entry and close. */
export function commitThemePicker(session: ThemePickerSession): ThemePickerSession {
  if (session.closed) {
    return refuse(session, {
      code: 'session-closed',
      message: 'Theme picker session is already closed',
    });
  }
  return { ...session, committedId: session.highlightedId, closed: true };
}

/** Cancel: revert the live preview to the original theme and close. */
export function cancelThemePicker(session: ThemePickerSession): ThemePickerSession {
  if (session.closed) {
    return refuse(session, {
      code: 'session-closed',
      message: 'Theme picker session is already closed',
    });
  }
  return { ...session, highlightedId: session.originalId, committedId: null, closed: true };
}

export interface ThemePickerOutcome {
  /** preview: show it, do not persist. apply: persist it. revert: restore it. */
  action: 'preview' | 'apply' | 'revert';
  themeId: string;
}

/** What the shell should do with the session right now. */
export function themePickerOutcome(session: ThemePickerSession): ThemePickerOutcome {
  if (!session.closed) return { action: 'preview', themeId: session.highlightedId };
  if (session.committedId !== null) return { action: 'apply', themeId: session.committedId };
  return { action: 'revert', themeId: session.originalId };
}
