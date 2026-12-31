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

/** Macro library keyed by store, as in Word's Organizer. */
export type MacroLibrary = Record<MacroStore, DocumentMacro[]>;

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

export interface MacroRunDecision {
  allowed: boolean;
  /** True when the user may explicitly enable content for this run. */
  prompt: boolean;
  reason: string;
}

export interface MacroRunResult {
  executed: number;
  log: string[];
  error: string | null;
}

/** Step-into debugging session over a macro's steps. */
export interface MacroDebugSession {
  macroName: string;
  nextIndex: number;
  done: boolean;
  log: string[];
}

export const AUTO_MACRO_NAMES = [
  'AutoExec',
  'AutoNew',
  'AutoOpen',
  'AutoClose',
  'AutoExit',
] as const;

export type DocumentEvent = 'open' | 'new' | 'close' | 'exit' | 'startup';

export const EVENT_AUTO_MACRO: Record<DocumentEvent, string> = {
  startup: 'AutoExec',
  new: 'AutoNew',
  open: 'AutoOpen',
  close: 'AutoClose',
  exit: 'AutoExit',
};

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

export const VBA_STATUS =
  'No VBA interpreter: VBA code is never executed. .docm/.dotm VBA parts are preserved verbatim on round-trip. Dockflow macros are declarative allowlisted steps (insert text, replace, marks, alignment, heading, page break, field) run through the editor/document model — sandboxed by construction, server-runnable, no client code execution.';

export const OFFICE_SCRIPTS_STATUS =
  'Office Scripts / web add-ins are not hosted. The supported automation surface is Dockflow declarative macros plus the app MCP API; add-in manifests are preserved as package parts where present but not loaded.';
export { canRunMacro } from './can-run-macro';
export { createMacro } from './create-macro';
export { defaultTrustCenter } from './default-trust-center';
export { deleteMacro } from './delete-macro';
export { deserializeMacroLibrary } from './deserialize-macro-library';
export { organizerTransfer } from './organizer-transfer';
export { pauseRecording } from './pause-recording';
export { recordStep } from './record-step';
export { resumeRecording } from './resume-recording';
export { runMacro } from './run-macro';
export { serializeMacroLibrary } from './serialize-macro-library';
export { setRelativeReferences } from './set-relative-references';
export { startDebugSession } from './start-debug-session';
export { startRecording } from './start-recording';
export { stepInto } from './step-into';
export { stopRecording } from './stop-recording';
export { upsertMacro } from './upsert-macro';
export { validateMacroName } from './validate-macro-name';
export { validateMacroStep } from './validate-macro-step';
