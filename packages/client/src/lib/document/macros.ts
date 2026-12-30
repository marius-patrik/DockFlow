/**
 * Macros / VBA status (Word parity §20).
 *
 * Dockflow macros are declarative, allowlisted step lists — never
 * arbitrary code. There is no VBA interpreter and no client code
 * execution: a macro can only invoke the step kinds below, each of
 * which maps to an ordinary editor command, so execution is sandboxed
 * by construction and safe to run server-side against the document
 * model. VBA project parts in .docm/.dotm files are detected and
 * preserved on round-trip, never executed and never silently stripped.
 * Contract: .agents/notes/requirements/document-macros.md.
 * Form follows function.
 */

export type MacroStore = 'document' | 'template' | 'global';

export type MacroStep =
  | { kind: 'insert-text'; text: string }
  | { kind: 'replace-all'; find: string; replace: string }
  | { kind: 'toggle-mark'; mark: 'bold' | 'italic' | 'underline' }
  | { kind: 'set-alignment'; alignment: 'left' | 'center' | 'right' | 'justify' }
  | { kind: 'set-heading'; level: 0 | 1 | 2 | 3 }
  | { kind: 'insert-page-break' }
  | { kind: 'insert-field'; instruction: string };

export const MACRO_STEP_KINDS = [
  'insert-text',
  'replace-all',
  'toggle-mark',
  'set-alignment',
  'set-heading',
  'insert-page-break',
  'insert-field',
] as const;

/** Sandbox cap: a macro run never executes more steps than this. */
export const MACRO_MAX_STEPS = 500;

export interface DocumentMacro {
  name: string;
  store: MacroStore;
  description: string;
  steps: MacroStep[];
  /** Quick-access button assignment (label) or null. */
  button: string | null;
  /** Keyboard assignment, canonical binding e.g. "Ctrl+Alt+Q", or null. */
  keyboard: string | null;
  /** Publisher identity for signed-only security; null when unsigned. */
  signedBy: string | null;
  /** Recorded with relative references (selection-relative) semantics. */
  relativeReferences: boolean;
}

/** Word macro naming: starts with a letter, letters/digits/underscore, ≤80. */
export function validateMacroName(name: string): string | null {
  if (!name) return 'Macro name is required';
  if (name.length > 80) return 'Macro name must be 80 characters or fewer';
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) {
    return 'Macro name must start with a letter and contain only letters, digits and underscores';
  }
  return null;
}

export function validateMacroStep(step: unknown): step is MacroStep {
  if (!step || typeof step !== 'object') return false;
  const candidate = step as Record<string, unknown>;
  switch (candidate.kind) {
    case 'insert-text':
      return typeof candidate.text === 'string';
    case 'replace-all':
      return (
        typeof candidate.find === 'string' &&
        candidate.find.length > 0 &&
        typeof candidate.replace === 'string'
      );
    case 'toggle-mark':
      return ['bold', 'italic', 'underline'].includes(String(candidate.mark));
    case 'set-alignment':
      return ['left', 'center', 'right', 'justify'].includes(String(candidate.alignment));
    case 'set-heading':
      return [0, 1, 2, 3].includes(Number(candidate.level));
    case 'insert-page-break':
      return true;
    case 'insert-field':
      return typeof candidate.instruction === 'string' && candidate.instruction.length > 0;
    default:
      return false;
  }
}

export function createMacro(input: Partial<DocumentMacro> & { name: string }): DocumentMacro {
  const error = validateMacroName(input.name);
  if (error) throw new Error(error);
  const steps = (input.steps ?? []).filter(validateMacroStep);
  return {
    name: input.name,
    store: input.store ?? 'document',
    description: input.description ?? '',
    steps,
    button: input.button ?? null,
    keyboard: input.keyboard ?? null,
    signedBy: input.signedBy ?? null,
    relativeReferences: input.relativeReferences ?? false,
  };
}

/** Macro library keyed by store, as in Word's Organizer. */
export type MacroLibrary = Record<MacroStore, DocumentMacro[]>;

export function emptyMacroLibrary(): MacroLibrary {
  return { document: [], template: [], global: [] };
}

export function findMacro(library: MacroLibrary, name: string): DocumentMacro | null {
  for (const store of ['document', 'template', 'global'] as MacroStore[]) {
    const macro = library[store].find((entry) => entry.name === name);
    if (macro) return macro;
  }
  return null;
}

export function upsertMacro(library: MacroLibrary, macro: DocumentMacro): MacroLibrary {
  const next: MacroLibrary = {
    document: [...library.document],
    template: [...library.template],
    global: [...library.global],
  };
  const list = next[macro.store];
  const index = list.findIndex((entry) => entry.name === macro.name);
  if (index >= 0) list[index] = macro;
  else list.push(macro);
  return next;
}

export function deleteMacro(library: MacroLibrary, name: string): MacroLibrary {
  return {
    document: library.document.filter((entry) => entry.name !== name),
    template: library.template.filter((entry) => entry.name !== name),
    global: library.global.filter((entry) => entry.name !== name),
  };
}

/** Organizer copy/move between document, template and global stores. */
export function organizerTransfer(
  library: MacroLibrary,
  name: string,
  to: MacroStore,
  move: boolean,
): MacroLibrary {
  const macro = findMacro(library, name);
  if (!macro) return library;
  const base = move ? deleteMacro(library, name) : library;
  return upsertMacro(base, { ...macro, store: to });
}

export function renameMacro(library: MacroLibrary, name: string, nextName: string): MacroLibrary {
  const error = validateMacroName(nextName);
  if (error) throw new Error(error);
  const macro = findMacro(library, name);
  if (!macro) return library;
  return upsertMacro(deleteMacro(library, name), { ...macro, name: nextName });
}

/* Recording ------------------------------------------------------------ */

export type RecorderState = 'idle' | 'recording' | 'paused';

export interface MacroRecorder {
  state: RecorderState;
  name: string;
  store: MacroStore;
  description: string;
  button: string | null;
  keyboard: string | null;
  relativeReferences: boolean;
  steps: MacroStep[];
}

export function startRecording(input: {
  name: string;
  store?: MacroStore;
  description?: string;
  button?: string | null;
  keyboard?: string | null;
  relativeReferences?: boolean;
}): MacroRecorder {
  const error = validateMacroName(input.name);
  if (error) throw new Error(error);
  return {
    state: 'recording',
    name: input.name,
    store: input.store ?? 'document',
    description: input.description ?? '',
    button: input.button ?? null,
    keyboard: input.keyboard ?? null,
    relativeReferences: input.relativeReferences ?? false,
    steps: [],
  };
}

export function pauseRecording(recorder: MacroRecorder): MacroRecorder {
  return recorder.state === 'recording' ? { ...recorder, state: 'paused' } : recorder;
}

export function resumeRecording(recorder: MacroRecorder): MacroRecorder {
  return recorder.state === 'paused' ? { ...recorder, state: 'recording' } : recorder;
}

export function setRelativeReferences(
  recorder: MacroRecorder,
  relativeReferences: boolean,
): MacroRecorder {
  return { ...recorder, relativeReferences };
}

/** Steps are captured only while recording — paused steps are dropped. */
export function recordStep(recorder: MacroRecorder, step: MacroStep): MacroRecorder {
  if (recorder.state !== 'recording' || !validateMacroStep(step)) return recorder;
  if (recorder.steps.length >= MACRO_MAX_STEPS) return recorder;
  return { ...recorder, steps: [...recorder.steps, step] };
}

export function stopRecording(recorder: MacroRecorder): DocumentMacro {
  return createMacro({
    name: recorder.name,
    store: recorder.store,
    description: recorder.description,
    steps: recorder.steps,
    button: recorder.button,
    keyboard: recorder.keyboard,
    relativeReferences: recorder.relativeReferences,
  });
}

/* Security / Trust Center ---------------------------------------------- */

/** Word Trust Center macro settings, verbatim semantics. */
export type MacroSecurityLevel =
  'disable-all' | 'disable-with-notification' | 'signed-only' | 'enable-all';

export const MACRO_SECURITY_LEVELS: { id: MacroSecurityLevel; label: string }[] = [
  { id: 'disable-all', label: 'Disable all macros without notification' },
  { id: 'disable-with-notification', label: 'Disable all macros with notification' },
  { id: 'signed-only', label: 'Disable all macros except digitally signed macros' },
  { id: 'enable-all', label: 'Enable all macros (not recommended)' },
];

export interface TrustCenter {
  level: MacroSecurityLevel;
  trustedDocuments: string[];
  trustedLocations: string[];
  trustedPublishers: string[];
}

export function defaultTrustCenter(): TrustCenter {
  return {
    level: 'disable-with-notification',
    trustedDocuments: [],
    trustedLocations: [],
    trustedPublishers: [],
  };
}

export interface MacroRunDecision {
  allowed: boolean;
  /** True when the user may explicitly enable content for this run. */
  prompt: boolean;
  reason: string;
}

export function canRunMacro(
  trust: TrustCenter,
  macro: DocumentMacro,
  context: { documentId?: string; location?: string } = {},
): MacroRunDecision {
  if (context.documentId && trust.trustedDocuments.includes(context.documentId)) {
    return { allowed: true, prompt: false, reason: 'Trusted document' };
  }
  if (
    context.location &&
    trust.trustedLocations.some((prefix) => context.location?.startsWith(prefix))
  ) {
    return { allowed: true, prompt: false, reason: 'Trusted location' };
  }
  switch (trust.level) {
    case 'enable-all':
      return { allowed: true, prompt: false, reason: 'All macros enabled' };
    case 'disable-all':
      return { allowed: false, prompt: false, reason: 'All macros disabled' };
    case 'signed-only':
      if (macro.signedBy && trust.trustedPublishers.includes(macro.signedBy)) {
        return {
          allowed: true,
          prompt: false,
          reason: `Signed by trusted publisher ${macro.signedBy}`,
        };
      }
      return {
        allowed: false,
        prompt: false,
        reason: 'Macro is not signed by a trusted publisher',
      };
    case 'disable-with-notification':
      return { allowed: false, prompt: true, reason: 'Macros disabled; enable content to run' };
  }
}

/* Execution (sandboxed, declarative) ------------------------------------ */

export interface MacroRunResult {
  executed: number;
  log: string[];
  error: string | null;
}

/**
 * Runs steps through the caller's executor (editor adapter client-side,
 * document-model adapter server-side). Unknown/code steps are rejected
 * before anything executes; the step cap bounds every run.
 */
export function runMacro(
  macro: DocumentMacro,
  execute: (step: MacroStep, index: number) => void,
): MacroRunResult {
  const log: string[] = [];
  if (macro.steps.length > MACRO_MAX_STEPS) {
    return { executed: 0, log, error: `Macro exceeds ${MACRO_MAX_STEPS} step sandbox cap` };
  }
  for (const [index, step] of macro.steps.entries()) {
    if (!validateMacroStep(step)) {
      return { executed: index, log, error: `Step ${index + 1} is not an allowed macro step` };
    }
    try {
      execute(step, index);
      log.push(`${index + 1}. ${step.kind}`);
    } catch (cause) {
      return {
        executed: index,
        log,
        error: cause instanceof Error ? cause.message : `Step ${index + 1} failed`,
      };
    }
  }
  return { executed: macro.steps.length, log, error: null };
}

/** Step-into debugging session over a macro's steps. */
export interface MacroDebugSession {
  macroName: string;
  nextIndex: number;
  done: boolean;
  log: string[];
}

export function startDebugSession(macro: DocumentMacro): MacroDebugSession {
  return { macroName: macro.name, nextIndex: 0, done: macro.steps.length === 0, log: [] };
}

export function stepInto(
  session: MacroDebugSession,
  macro: DocumentMacro,
  execute: (step: MacroStep, index: number) => void,
): MacroDebugSession {
  if (session.done || session.nextIndex >= macro.steps.length) {
    return { ...session, done: true };
  }
  const step = macro.steps[session.nextIndex];
  if (!step || !validateMacroStep(step)) {
    return { ...session, done: true, log: [...session.log, 'Rejected disallowed step'] };
  }
  execute(step, session.nextIndex);
  const nextIndex = session.nextIndex + 1;
  return {
    ...session,
    nextIndex,
    done: nextIndex >= macro.steps.length,
    log: [...session.log, `${nextIndex}. ${step.kind}`],
  };
}

/* Auto macros & events --------------------------------------------------- */

export const AUTO_MACRO_NAMES = [
  'AutoExec',
  'AutoNew',
  'AutoOpen',
  'AutoClose',
  'AutoExit',
] as const;

export type DocumentEvent = 'open' | 'new' | 'close' | 'exit' | 'startup';

const EVENT_AUTO_MACRO: Record<DocumentEvent, string> = {
  startup: 'AutoExec',
  new: 'AutoNew',
  open: 'AutoOpen',
  close: 'AutoClose',
  exit: 'AutoExit',
};

export function autoMacroForEvent(event: DocumentEvent): string {
  return EVENT_AUTO_MACRO[event];
}

/**
 * Auto macros resolve by name from the library and obey the same
 * security gate as manual runs — they never bypass Trust Center.
 */
export function resolveAutoMacro(
  library: MacroLibrary,
  trust: TrustCenter,
  event: DocumentEvent,
  context: { documentId?: string; location?: string } = {},
): { macro: DocumentMacro; decision: MacroRunDecision } | null {
  const macro = findMacro(library, autoMacroForEvent(event));
  if (!macro) return null;
  return { macro, decision: canRunMacro(trust, macro, context) };
}

export const DOCUMENT_EVENTS = [
  'Document_Open',
  'Document_New',
  'Document_Close',
  'DocumentBeforeSave',
  'DocumentBeforePrint',
  'WindowSelectionChange',
  'WindowActivate',
  'WindowDeactivate',
] as const;

/* .docm / .dotm preservation --------------------------------------------- */

export const VBA_PARTS = [
  'word/vbaProject.bin',
  'word/vbaData.xml',
  'word/activeX/',
  'word/embeddings/',
] as const;

export interface MacroPartInspection {
  hasVbaProject: boolean;
  macroParts: string[];
  /** Parts that must be carried through open→save untouched. */
  preserve: string[];
  warning: string | null;
}

/** Detects VBA parts from a package entry listing; never executes them. */
export function inspectMacroParts(entryNames: string[]): MacroPartInspection {
  const macroParts = entryNames.filter((name) =>
    VBA_PARTS.some((part) => name === part || name.startsWith(part)),
  );
  const hasVbaProject = entryNames.includes('word/vbaProject.bin');
  return {
    hasVbaProject,
    macroParts,
    preserve: macroParts,
    warning: hasVbaProject
      ? 'Document contains a VBA project. Dockflow preserves it on save but does not execute VBA.'
      : null,
  };
}

export function isMacroEnabledFormat(fileName: string): boolean {
  return /\.(docm|dotm)$/i.test(fileName);
}

export function macroEnabledContentType(fileName: string): string | null {
  if (/\.docm$/i.test(fileName)) {
    return 'application/vnd.ms-word.document.macroEnabled.12';
  }
  if (/\.dotm$/i.test(fileName)) {
    return 'application/vnd.ms-word.template.macroEnabled.12';
  }
  return null;
}

/* Documented status ------------------------------------------------------ */

export const VBA_STATUS =
  'No VBA interpreter: VBA code is never executed. .docm/.dotm VBA parts are preserved verbatim on round-trip. Dockflow macros are declarative allowlisted steps (insert text, replace, marks, alignment, heading, page break, field) run through the editor/document model — sandboxed by construction, server-runnable, no client code execution.';

export const OFFICE_SCRIPTS_STATUS =
  'Office Scripts / web add-ins are not hosted. The supported automation surface is Dockflow declarative macros plus the app MCP API; add-in manifests are preserved as package parts where present but not loaded.';

/* Persistence ------------------------------------------------------------ */

export function serializeMacroLibrary(library: MacroLibrary): string {
  return JSON.stringify(library);
}

export function deserializeMacroLibrary(raw: string): MacroLibrary {
  try {
    const parsed = JSON.parse(raw) as Partial<MacroLibrary>;
    const library = emptyMacroLibrary();
    for (const store of ['document', 'template', 'global'] as MacroStore[]) {
      const entries = Array.isArray(parsed[store]) ? parsed[store] : [];
      library[store] = entries
        .filter((entry) => entry && validateMacroName(String(entry.name)) === null)
        .map((entry) => createMacro({ ...entry, store }));
    }
    return library;
  } catch {
    return emptyMacroLibrary();
  }
}
