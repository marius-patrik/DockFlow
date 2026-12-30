import { describe, expect, test } from 'bun:test';
import { autoMacroForEvent } from '../../../packages/client/src/lib/document/auto-macro-for-event';
import { canRunMacro } from '../../../packages/client/src/lib/document/can-run-macro';
import { createMacro } from '../../../packages/client/src/lib/document/create-macro';
import { defaultTrustCenter } from '../../../packages/client/src/lib/document/default-trust-center';
import { deleteMacro } from '../../../packages/client/src/lib/document/delete-macro';
import { deserializeMacroLibrary } from '../../../packages/client/src/lib/document/deserialize-macro-library';
import { emptyMacroLibrary } from '../../../packages/client/src/lib/document/empty-macro-library';
import { inspectMacroParts } from '../../../packages/client/src/lib/document/inspect-macro-parts';
import { isMacroEnabledFormat } from '../../../packages/client/src/lib/document/is-macro-enabled-format';
import { macroEnabledContentType } from '../../../packages/client/src/lib/document/macro-enabled-content-type';
import { MACRO_MAX_STEPS } from '../../../packages/client/src/lib/document/macros';
import { organizerTransfer } from '../../../packages/client/src/lib/document/organizer-transfer';
import { pauseRecording } from '../../../packages/client/src/lib/document/pause-recording';
import { recordStep } from '../../../packages/client/src/lib/document/record-step';
import { renameMacro } from '../../../packages/client/src/lib/document/rename-macro';
import { resolveAutoMacro } from '../../../packages/client/src/lib/document/resolve-auto-macro';
import { resumeRecording } from '../../../packages/client/src/lib/document/resume-recording';
import { runMacro } from '../../../packages/client/src/lib/document/run-macro';
import { serializeMacroLibrary } from '../../../packages/client/src/lib/document/serialize-macro-library';
import { startDebugSession } from '../../../packages/client/src/lib/document/start-debug-session';
import { startRecording } from '../../../packages/client/src/lib/document/start-recording';
import { stepInto } from '../../../packages/client/src/lib/document/step-into';
import { stopRecording } from '../../../packages/client/src/lib/document/stop-recording';
import { upsertMacro } from '../../../packages/client/src/lib/document/upsert-macro';
import { validateMacroName } from '../../../packages/client/src/lib/document/validate-macro-name';
import { validateMacroStep } from '../../../packages/client/src/lib/document/validate-macro-step';

describe('document macros §20', () => {
  test('Word macro naming rules', () => {
    expect(validateMacroName('AutoOpen')).toBeNull();
    expect(validateMacroName('My_Macro2')).toBeNull();
    expect(validateMacroName('2Bad')).not.toBeNull();
    expect(validateMacroName('has space')).not.toBeNull();
    expect(validateMacroName('')).not.toBeNull();
    expect(validateMacroName('A'.repeat(81))).not.toBeNull();
  });

  test('only allowlisted declarative steps validate — no code steps', () => {
    expect(validateMacroStep({ kind: 'insert-text', text: 'hi' })).toBe(true);
    expect(validateMacroStep({ kind: 'eval', code: 'process.exit()' })).toBe(false);
    expect(validateMacroStep({ kind: 'shell', command: 'rm' })).toBe(false);
    expect(validateMacroStep(null)).toBe(false);
    expect(validateMacroStep({ kind: 'replace-all', find: '', replace: 'x' })).toBe(false);
  });

  test('recorder: pause drops steps, resume captures, relative refs + assignments kept', () => {
    let recorder = startRecording({
      name: 'Greeting',
      store: 'template',
      description: 'Says hello',
      keyboard: 'Ctrl+Alt+Q',
      button: 'Greeting',
      relativeReferences: true,
    });
    recorder = recordStep(recorder, { kind: 'insert-text', text: 'Hello' });
    recorder = pauseRecording(recorder);
    recorder = recordStep(recorder, { kind: 'insert-text', text: 'dropped' });
    recorder = resumeRecording(recorder);
    recorder = recordStep(recorder, { kind: 'toggle-mark', mark: 'bold' });
    const macro = stopRecording(recorder);
    expect(macro.steps).toHaveLength(2);
    expect(macro.store).toBe('template');
    expect(macro.keyboard).toBe('Ctrl+Alt+Q');
    expect(macro.button).toBe('Greeting');
    expect(macro.relativeReferences).toBe(true);
    expect(macro.description).toBe('Says hello');
  });

  test('organizer copy/move/delete/rename between stores', () => {
    let library = upsertMacro(emptyMacroLibrary(), createMacro({ name: 'Alpha' }));
    library = organizerTransfer(library, 'Alpha', 'global', false);
    expect(library.document).toHaveLength(1);
    expect(library.global).toHaveLength(1);
    library = organizerTransfer(library, 'Alpha', 'template', true);
    expect(library.template).toHaveLength(1);
    library = renameMacro(library, 'Alpha', 'Beta');
    expect(library.template[0]?.name).toBe('Beta');
    library = deleteMacro(library, 'Beta');
    expect(library.template).toHaveLength(0);
    expect(() => renameMacro(library, 'Beta', 'bad name')).toThrow();
  });

  test('Trust Center security levels gate runs', () => {
    const macro = createMacro({ name: 'Alpha' });
    const signed = createMacro({ name: 'Signed', signedBy: 'Contoso' });
    const trust = defaultTrustCenter();
    expect(canRunMacro(trust, macro)).toMatchObject({ allowed: false, prompt: true });
    expect(canRunMacro({ ...trust, level: 'disable-all' }, macro)).toMatchObject({
      allowed: false,
      prompt: false,
    });
    expect(canRunMacro({ ...trust, level: 'enable-all' }, macro).allowed).toBe(true);
    expect(canRunMacro({ ...trust, level: 'signed-only' }, macro).allowed).toBe(false);
    expect(
      canRunMacro({ ...trust, level: 'signed-only', trustedPublishers: ['Contoso'] }, signed)
        .allowed,
    ).toBe(true);
    expect(
      canRunMacro({ ...trust, level: 'disable-all', trustedDocuments: ['doc1'] }, macro, {
        documentId: 'doc1',
      }).allowed,
    ).toBe(true);
    expect(
      canRunMacro({ ...trust, trustedLocations: ['/trusted/'] }, macro, {
        location: '/trusted/a.docx',
      }).allowed,
    ).toBe(true);
  });

  test('run executes steps in order, stops on error, enforces sandbox cap', () => {
    const macro = createMacro({
      name: 'Alpha',
      steps: [
        { kind: 'insert-text', text: 'a' },
        { kind: 'set-alignment', alignment: 'center' },
      ],
    });
    const seen: string[] = [];
    expect(runMacro(macro, (step) => seen.push(step.kind))).toMatchObject({
      executed: 2,
      error: null,
    });
    expect(seen).toEqual(['insert-text', 'set-alignment']);
    const failing = runMacro(macro, () => {
      throw new Error('boom');
    });
    expect(failing).toMatchObject({ executed: 0, error: 'boom' });
    const huge = createMacro({
      name: 'Huge',
      steps: Array.from({ length: MACRO_MAX_STEPS + 1 }, () => ({
        kind: 'insert-page-break' as const,
      })),
    });
    expect(runMacro(huge, () => {}).error).toContain('sandbox cap');
  });

  test('step-into debugging advances one step at a time', () => {
    const macro = createMacro({
      name: 'Alpha',
      steps: [{ kind: 'insert-text', text: 'a' }, { kind: 'insert-page-break' }],
    });
    let session = startDebugSession(macro);
    const seen: number[] = [];
    session = stepInto(session, macro, (_step, index) => seen.push(index));
    expect(session).toMatchObject({ nextIndex: 1, done: false });
    session = stepInto(session, macro, (_step, index) => seen.push(index));
    expect(session).toMatchObject({ nextIndex: 2, done: true });
    session = stepInto(session, macro, (_step, index) => seen.push(index));
    expect(seen).toEqual([0, 1]);
  });

  test('auto macros resolve by event and obey security', () => {
    expect(autoMacroForEvent('open')).toBe('AutoOpen');
    expect(autoMacroForEvent('new')).toBe('AutoNew');
    expect(autoMacroForEvent('close')).toBe('AutoClose');
    expect(autoMacroForEvent('startup')).toBe('AutoExec');
    const library = upsertMacro(emptyMacroLibrary(), createMacro({ name: 'AutoOpen' }));
    const resolved = resolveAutoMacro(library, defaultTrustCenter(), 'open');
    expect(resolved?.macro.name).toBe('AutoOpen');
    expect(resolved?.decision.allowed).toBe(false);
    expect(resolveAutoMacro(library, defaultTrustCenter(), 'close')).toBeNull();
  });

  test('.docm/.dotm VBA parts detected for preservation, never stripped', () => {
    const inspection = inspectMacroParts([
      '[Content_Types].xml',
      'word/document.xml',
      'word/vbaProject.bin',
      'word/vbaData.xml',
      'word/activeX/activeX1.xml',
    ]);
    expect(inspection.hasVbaProject).toBe(true);
    expect(inspection.preserve).toContain('word/vbaProject.bin');
    expect(inspection.warning).toContain('does not execute VBA');
    expect(inspectMacroParts(['word/document.xml']).hasVbaProject).toBe(false);
    expect(isMacroEnabledFormat('a.docm')).toBe(true);
    expect(isMacroEnabledFormat('a.dotm')).toBe(true);
    expect(isMacroEnabledFormat('a.docx')).toBe(false);
    expect(macroEnabledContentType('a.docm')).toContain('macroEnabled');
    expect(macroEnabledContentType('a.docx')).toBeNull();
  });

  test('library persistence round-trips and drops junk', () => {
    const library = upsertMacro(
      emptyMacroLibrary(),
      createMacro({ name: 'Alpha', steps: [{ kind: 'insert-text', text: 'x' }] }),
    );
    expect(deserializeMacroLibrary(serializeMacroLibrary(library))).toEqual(library);
    expect(deserializeMacroLibrary('not json')).toEqual(emptyMacroLibrary());
    expect(
      deserializeMacroLibrary('{"document":[{"name":"bad name"},{"name":"Good"}]}').document,
    ).toHaveLength(1);
  });
});
