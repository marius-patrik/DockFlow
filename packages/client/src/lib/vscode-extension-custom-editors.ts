/**
 * VS Code extension custom editors (parity §14, PLAN 49):
 * `contributes.customEditors` from extension manifests — parse and
 * validate contributions, match a file name against their selector
 * globs, resolve which editor opens a file (user
 * `workbench.editorAssociations`-style overrides over contribution
 * priority), and list the "Reopen Editor With…" options. Pure,
 * shared client/server; rendering a custom editor (webview host)
 * and the reopen picker UI remain.
 *
 * Gated by the `extensions.customEditors` switch (default on): when
 * off, resolution falls back to the default editor by name, never
 * silently. Fail-closed with named issues: a contribution without
 * viewType/displayName/selector, a duplicate viewType, or an
 * association pointing at an unknown viewType is reported, never
 * dropped or half-applied.
 */

export type CustomEditorPriority = 'default' | 'option';

export interface CustomEditorContribution {
  /** Contributing extension id (`publisher.name`). */
  extensionId: string;
  /** VS Code view type, unique across all extensions. */
  viewType: string;
  displayName: string;
  /** Selector filename globs, e.g. `*.drawio`, `**\/*.svg`. */
  filenamePatterns: string[];
  /**
   * `default`: opens matching files unless the user associated
   * otherwise. `option`: only offered via Reopen With.
   */
  priority: CustomEditorPriority;
}

export interface CustomEditorIssue {
  code:
    | 'not-an-object'
    | 'missing-extension-id'
    | 'missing-view-type'
    | 'invalid-view-type'
    | 'missing-display-name'
    | 'missing-selector'
    | 'invalid-selector'
    | 'invalid-priority'
    | 'duplicate-view-type'
    | 'association-unknown-view-type';
  message: string;
  viewType?: string | undefined;
}

export interface ParsedCustomEditors {
  editors: CustomEditorContribution[];
  issues: CustomEditorIssue[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

function parseEntry(
  extensionId: string,
  entry: unknown,
  issues: CustomEditorIssue[],
): CustomEditorContribution | undefined {
  if (!isRecord(entry)) {
    issues.push({
      code: 'not-an-object',
      message: `${extensionId}: custom editor is not an object`,
    });
    return undefined;
  }
  const viewType = str(entry.viewType);
  if (!viewType) {
    issues.push({
      code: 'missing-view-type',
      message: `${extensionId}: custom editor without viewType`,
    });
    return undefined;
  }
  if (/\s/.test(viewType)) {
    issues.push({
      code: 'invalid-view-type',
      message: `${extensionId}: viewType "${viewType}" contains whitespace`,
      viewType,
    });
    return undefined;
  }
  const displayName = str(entry.displayName);
  if (!displayName) {
    issues.push({
      code: 'missing-display-name',
      message: `${extensionId}: custom editor "${viewType}" without displayName`,
      viewType,
    });
    return undefined;
  }
  const selector = entry.selector;
  if (!Array.isArray(selector) || selector.length === 0) {
    issues.push({
      code: 'missing-selector',
      message: `${extensionId}: custom editor "${viewType}" without a selector`,
      viewType,
    });
    return undefined;
  }
  const filenamePatterns: string[] = [];
  for (const item of selector) {
    const pattern = isRecord(item) ? str(item.filenamePattern) : undefined;
    if (!pattern) {
      issues.push({
        code: 'invalid-selector',
        message: `${extensionId}: custom editor "${viewType}" selector entry without filenamePattern`,
        viewType,
      });
      return undefined;
    }
    filenamePatterns.push(pattern);
  }
  let priority: CustomEditorPriority = 'option';
  if (entry.priority === 'default' || entry.priority === 'option') {
    priority = entry.priority;
  } else if (entry.priority !== undefined) {
    issues.push({
      code: 'invalid-priority',
      message: `${extensionId}: custom editor "${viewType}" priority must be "default" or "option", got ${JSON.stringify(entry.priority)}; treated as "option"`,
      viewType,
    });
  }
  return { extensionId, viewType, displayName, filenamePatterns, priority };
}

/**
 * Parse one extension's `contributes` object (or a bare
 * `customEditors` array). Invalid entries are named and skipped;
 * valid siblings survive.
 */
export function parseCustomEditors(extensionId: string, contributes: unknown): ParsedCustomEditors {
  const issues: CustomEditorIssue[] = [];
  const editors: CustomEditorContribution[] = [];
  if (!str(extensionId)) {
    issues.push({
      code: 'missing-extension-id',
      message: 'custom editors without an extension id',
    });
    return { editors, issues };
  }
  const raw = Array.isArray(contributes)
    ? contributes
    : isRecord(contributes)
      ? contributes.customEditors
      : undefined;
  if (raw === undefined) return { editors, issues };
  if (!Array.isArray(raw)) {
    issues.push({
      code: 'not-an-object',
      message: `${extensionId}: contributes.customEditors is not an array`,
    });
    return { editors, issues };
  }
  for (const entry of raw) {
    const editor = parseEntry(extensionId, entry, issues);
    if (editor) editors.push(editor);
  }
  return { editors, issues };
}

/**
 * Merge parsed contributions from several extensions. viewType is
 * globally unique in VS Code: the first contribution wins, later
 * duplicates are named and dropped.
 */
export function mergeCustomEditors(parsed: ParsedCustomEditors[]): ParsedCustomEditors {
  const editors: CustomEditorContribution[] = [];
  const issues: CustomEditorIssue[] = [];
  const seen = new Map<string, string>();
  for (const part of parsed) {
    issues.push(...part.issues);
    for (const editor of part.editors) {
      const first = seen.get(editor.viewType);
      if (first !== undefined) {
        issues.push({
          code: 'duplicate-view-type',
          message: `viewType "${editor.viewType}" contributed by both ${first} and ${editor.extensionId}; first wins`,
          viewType: editor.viewType,
        });
        continue;
      }
      seen.set(editor.viewType, editor.extensionId);
      editors.push(editor);
    }
  }
  return { editors, issues };
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Compile a VS Code filename glob to a RegExp: `*` (within one path
 * segment), `**` (across segments, `**\/` also matches zero
 * segments), `?`, and `{a,b}` alternation. Matching is
 * case-insensitive, like VS Code's editor associations.
 */
export function filenamePatternToRegExp(pattern: string): RegExp {
  let source = '';
  let i = 0;
  while (i < pattern.length) {
    const char = pattern[i] as string;
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        if (pattern[i + 2] === '/') {
          source += '(?:.*/)?';
          i += 3;
        } else {
          source += '.*';
          i += 2;
        }
      } else {
        source += '[^/]*';
        i += 1;
      }
    } else if (char === '?') {
      source += '[^/]';
      i += 1;
    } else if (char === '{') {
      const close = pattern.indexOf('}', i);
      if (close === -1) {
        source += escapeRegExp(char);
        i += 1;
      } else {
        const alternatives = pattern
          .slice(i + 1, close)
          .split(',')
          .map((alt) => filenamePatternToRegExp(alt).source.slice(1, -1));
        source += `(?:${alternatives.join('|')})`;
        i = close + 1;
      }
    } else {
      source += escapeRegExp(char);
      i += 1;
    }
  }
  return new RegExp(`^${source}$`, 'i');
}

/** Whether a selector glob matches a file name or path. */
export function matchesFilenamePattern(pattern: string, fileName: string): boolean {
  const normalized = fileName.replace(/\\/g, '/');
  if (filenamePatternToRegExp(pattern).test(normalized)) return true;
  // A pattern without a path segment matches the basename anywhere.
  if (!pattern.includes('/')) {
    const basename = normalized.slice(normalized.lastIndexOf('/') + 1);
    return filenamePatternToRegExp(pattern).test(basename);
  }
  return false;
}

/**
 * Editors whose selector matches the file, `default`-priority first,
 * contribution order preserved within each priority (Reopen With
 * order).
 */
export function matchCustomEditors(
  editors: CustomEditorContribution[],
  fileName: string,
): CustomEditorContribution[] {
  const matched = editors.filter((editor) =>
    editor.filenamePatterns.some((pattern) => matchesFilenamePattern(pattern, fileName)),
  );
  return [
    ...matched.filter((editor) => editor.priority === 'default'),
    ...matched.filter((editor) => editor.priority === 'option'),
  ];
}

export type CustomEditorResolution =
  | { kind: 'custom'; editor: CustomEditorContribution; via: 'association' | 'priority' }
  | {
      kind: 'default';
      reason: 'disabled' | 'no-match' | 'association-default' | 'association-unknown-view-type';
      issues: CustomEditorIssue[];
    };

export interface ResolveCustomEditorOptions {
  /** The `extensions.customEditors` switch; anything but false is on. */
  enabled?: boolean | undefined;
  /**
   * User associations, glob -> viewType (or `default` for the text
   * editor), as in `workbench.editorAssociations`. Later keys win.
   */
  associations?: Record<string, string> | undefined;
}

/**
 * Decide which editor opens a file: switch off -> default; a user
 * association beats contribution priority; otherwise the first
 * matching `default`-priority editor; `option` editors never open
 * a file unasked.
 */
export function resolveCustomEditor(
  editors: CustomEditorContribution[],
  fileName: string,
  options: ResolveCustomEditorOptions = {},
): CustomEditorResolution {
  if (options.enabled === false) return { kind: 'default', reason: 'disabled', issues: [] };
  const associations = options.associations ?? {};
  let associated: string | undefined;
  for (const [glob, viewType] of Object.entries(associations)) {
    if (matchesFilenamePattern(glob, fileName)) associated = viewType;
  }
  if (associated !== undefined) {
    if (associated === 'default') {
      return { kind: 'default', reason: 'association-default', issues: [] };
    }
    const editor = editors.find((candidate) => candidate.viewType === associated);
    if (!editor) {
      return {
        kind: 'default',
        reason: 'association-unknown-view-type',
        issues: [
          {
            code: 'association-unknown-view-type',
            message: `editor association for "${fileName}" names unknown viewType "${associated}"`,
            viewType: associated,
          },
        ],
      };
    }
    return { kind: 'custom', editor, via: 'association' };
  }
  const first = matchCustomEditors(editors, fileName).find(
    (editor) => editor.priority === 'default',
  );
  if (first) return { kind: 'custom', editor: first, via: 'priority' };
  return { kind: 'default', reason: 'no-match', issues: [] };
}

export interface ReopenWithOption {
  viewType: string;
  displayName: string;
  /** True for the editor resolution would open by default. */
  isDefaultChoice: boolean;
}

/**
 * "Reopen Editor With…" options for a file: matching custom editors
 * (default-priority first) plus the built-in text editor
 * (`viewType: 'default'`), marking the resolved default choice.
 */
export function reopenWithOptions(
  editors: CustomEditorContribution[],
  fileName: string,
  options: ResolveCustomEditorOptions = {},
): ReopenWithOption[] {
  const resolution = resolveCustomEditor(editors, fileName, options);
  const defaultViewType = resolution.kind === 'custom' ? resolution.editor.viewType : 'default';
  const matched = options.enabled === false ? [] : matchCustomEditors(editors, fileName);
  return [
    ...matched.map((editor) => ({
      viewType: editor.viewType,
      displayName: editor.displayName,
      isDefaultChoice: editor.viewType === defaultViewType,
    })),
    {
      viewType: 'default',
      displayName: 'Text Editor',
      isDefaultChoice: defaultViewType === 'default',
    },
  ];
}
