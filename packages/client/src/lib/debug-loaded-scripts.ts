/**
 * Debug loaded scripts (VS Code parity §12, PLAN 45): the model behind
 * the Run and Debug view's Loaded Scripts section — the sources a
 * debug adapter reports via DAP `loadedSource` events and the
 * `loadedSources` request. Pure, shared client/server; sending the
 * DAP requests and rendering the section remain.
 *
 * Fail-closed with named issues: a source with neither a path nor a
 * positive sourceReference cannot be opened and is reported, never
 * listed as openable; `changed`/`removed` events for unknown sources
 * are named, not silently invented or dropped; a malformed checksum
 * is refused rather than trusted for staleness checks. Identity is
 * the path when present, else the sourceReference, matching how
 * VS Code keys loaded sources across events.
 */

export type LoadedScriptPresentation = 'normal' | 'deemphasize';

export interface LoadedScriptChecksum {
  algorithm: 'MD5' | 'SHA1' | 'SHA256' | 'timestamp';
  checksum: string;
}

export interface LoadedScript {
  name: string;
  /** Filesystem path; absent for adapter-served (virtual) sources. */
  path?: string | undefined;
  /** DAP sourceReference; > 0 means content comes from the adapter. */
  sourceReference?: number | undefined;
  /** Adapter-provided origin, e.g. 'internal module' or a package name. */
  origin?: string | undefined;
  presentationHint?: LoadedScriptPresentation | undefined;
  checksums?: LoadedScriptChecksum[] | undefined;
}

export interface LoadedScriptIssue {
  code:
    | 'missing-name'
    | 'unopenable-source'
    | 'invalid-source-reference'
    | 'invalid-checksum'
    | 'duplicate-source'
    | 'unknown-changed-source'
    | 'unknown-removed-source';
  message: string;
  name?: string | undefined;
}

function checksumHexLength(algorithm: LoadedScriptChecksum['algorithm']): number | null {
  switch (algorithm) {
    case 'MD5':
      return 32;
    case 'SHA1':
      return 40;
    case 'SHA256':
      return 64;
    case 'timestamp':
      return null;
  }
}

/** Stable identity of a loaded script across adapter events. */
export function loadedScriptKey(script: LoadedScript): string {
  if (script.path) return `path:${script.path}`;
  return `ref:${script.sourceReference ?? 0}`;
}

/** Validate one loaded script; every problem is a named issue. */
export function validateLoadedScript(script: LoadedScript): LoadedScriptIssue[] {
  const issues: LoadedScriptIssue[] = [];
  const name = script.name?.trim();
  if (!name) {
    issues.push({ code: 'missing-name', message: 'Loaded script has no name' });
  }
  const ref = script.sourceReference;
  if (ref !== undefined && (!Number.isInteger(ref) || ref < 0)) {
    issues.push({
      code: 'invalid-source-reference',
      message: `Loaded script ${name || '(unnamed)'} has invalid sourceReference: ${ref}`,
      name,
    });
  }
  if (!script.path && !(ref !== undefined && ref > 0)) {
    issues.push({
      code: 'unopenable-source',
      message: `Loaded script ${name || '(unnamed)'} has neither path nor sourceReference`,
      name,
    });
  }
  for (const entry of script.checksums ?? []) {
    const expected = checksumHexLength(entry.algorithm);
    const valid =
      expected === null
        ? /^\d+$/.test(entry.checksum)
        : entry.checksum.length === expected && /^[0-9a-fA-F]+$/.test(entry.checksum);
    if (!valid) {
      issues.push({
        code: 'invalid-checksum',
        message: `Loaded script ${name || '(unnamed)'} ${entry.algorithm} checksum is malformed`,
        name,
      });
    }
  }
  return issues;
}

export type LoadedScriptEventReason = 'new' | 'changed' | 'removed';

export interface LoadedScriptEvent {
  reason: LoadedScriptEventReason;
  source: LoadedScript;
}

export interface LoadedScriptsState {
  scripts: LoadedScript[];
  issues: LoadedScriptIssue[];
}

/**
 * Apply one DAP `loadedSource` event. `new` inserts (replacing a
 * duplicate identity is a named issue, newest wins), `changed`
 * replaces a known source, `removed` deletes it. Unknown
 * changed/removed targets and invalid sources are named issues and
 * leave the state otherwise untouched.
 */
export function applyLoadedScriptEvent(
  state: LoadedScript[],
  event: LoadedScriptEvent,
): LoadedScriptsState {
  const issues = validateLoadedScript(event.source);
  if (issues.some((issue) => issue.code !== 'invalid-checksum')) {
    return { scripts: [...state], issues };
  }
  const key = loadedScriptKey(event.source);
  const index = state.findIndex((script) => loadedScriptKey(script) === key);
  if (event.reason === 'new') {
    if (index >= 0) {
      issues.push({
        code: 'duplicate-source',
        message: `Loaded script already known: ${event.source.name}`,
        name: event.source.name,
      });
      const scripts = [...state];
      scripts[index] = event.source;
      return { scripts, issues };
    }
    return { scripts: [...state, event.source], issues };
  }
  if (index < 0) {
    issues.push({
      code: event.reason === 'changed' ? 'unknown-changed-source' : 'unknown-removed-source',
      message: `${event.reason} event for unknown loaded script: ${event.source.name}`,
      name: event.source.name,
    });
    return { scripts: [...state], issues };
  }
  if (event.reason === 'changed') {
    const scripts = [...state];
    scripts[index] = event.source;
    return { scripts, issues };
  }
  return { scripts: state.filter((_, i) => i !== index), issues };
}

/**
 * Normalise a `loadedSources` response: invalid entries are named
 * and dropped, duplicates collapse to the last occurrence.
 */
export function normaliseLoadedScripts(sources: LoadedScript[]): LoadedScriptsState {
  const issues: LoadedScriptIssue[] = [];
  const byKey = new Map<string, LoadedScript>();
  for (const source of sources) {
    const found = validateLoadedScript(source);
    issues.push(...found);
    if (found.some((issue) => issue.code !== 'invalid-checksum')) continue;
    const key = loadedScriptKey(source);
    if (byKey.has(key)) {
      issues.push({
        code: 'duplicate-source',
        message: `Loaded script already known: ${source.name}`,
        name: source.name,
      });
    }
    byKey.set(key, source);
  }
  return { scripts: [...byKey.values()], issues };
}

export type LoadedScriptOpenPlan =
  | { action: 'open-path'; path: string }
  | {
      action: 'request-source';
      request: {
        command: 'source';
        arguments: { source: LoadedScript; sourceReference: number };
      };
    }
  | { action: 'refuse'; reason: 'unopenable-source' };

/**
 * How opening a loaded script works: a real path opens directly,
 * an adapter-served source needs a DAP `source` request, anything
 * else is refused by name. Path wins when both are present, as in
 * VS Code, so breakpoints bind to the file on disk.
 */
export function planOpenLoadedScript(script: LoadedScript): LoadedScriptOpenPlan {
  if (script.path) return { action: 'open-path', path: script.path };
  const ref = script.sourceReference;
  if (ref !== undefined && Number.isInteger(ref) && ref > 0) {
    return {
      action: 'request-source',
      request: { command: 'source', arguments: { source: script, sourceReference: ref } },
    };
  }
  return { action: 'refuse', reason: 'unopenable-source' };
}

export interface LoadedScriptGroup {
  /** Origin label, or 'workspace'/'adapter' when the adapter gave none. */
  label: string;
  scripts: LoadedScript[];
}

/**
 * Group scripts for the Loaded Scripts section: by adapter origin
 * when given, else workspace files before adapter-served sources;
 * deemphasised (library/internal) scripts sort after normal ones
 * within a group, then by name. Groups sort by label with the
 * workspace group first.
 */
export function loadedScriptGroups(scripts: LoadedScript[]): LoadedScriptGroup[] {
  const groups = new Map<string, LoadedScript[]>();
  for (const script of scripts) {
    const label = script.origin ?? (script.path ? 'workspace' : 'adapter');
    const group = groups.get(label);
    if (group) group.push(script);
    else groups.set(label, [script]);
  }
  const rank = (label: string) => (label === 'workspace' ? 0 : label === 'adapter' ? 2 : 1);
  return [...groups.entries()]
    .map(([label, members]) => ({
      label,
      scripts: [...members].sort(
        (a, b) =>
          Number(a.presentationHint === 'deemphasize') -
            Number(b.presentationHint === 'deemphasize') ||
          a.name.localeCompare(b.name) ||
          loadedScriptKey(a).localeCompare(loadedScriptKey(b)),
      ),
    }))
    .sort((a, b) => rank(a.label) - rank(b.label) || a.label.localeCompare(b.label));
}

/** Case-insensitive substring filter over name, path and origin. */
export function filterLoadedScripts(scripts: LoadedScript[], query: string): LoadedScript[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...scripts];
  return scripts.filter((script) =>
    [script.name, script.path ?? '', script.origin ?? ''].some((field) =>
      field.toLowerCase().includes(needle),
    ),
  );
}

/**
 * Whether two reports of the same script disagree on content,
 * by shared checksum algorithm. No shared valid checksum means
 * unknown, reported as null rather than guessed.
 */
export function loadedScriptContentChanged(
  before: LoadedScript,
  after: LoadedScript,
): boolean | null {
  const valid = (script: LoadedScript) =>
    new Map(
      (script.checksums ?? [])
        .filter(
          (entry) =>
            !validateLoadedScript({ ...script, checksums: [entry] }).some(
              (issue) => issue.code === 'invalid-checksum',
            ),
        )
        .map((entry) => [entry.algorithm, entry.checksum.toLowerCase()]),
    );
  const a = valid(before);
  const b = valid(after);
  for (const [algorithm, checksum] of a) {
    const other = b.get(algorithm);
    if (other !== undefined) return other !== checksum;
  }
  return null;
}
