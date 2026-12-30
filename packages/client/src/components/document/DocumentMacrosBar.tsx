import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { canRunMacro } from '@/lib/document/can-run-macro';
import { createMacro } from '@/lib/document/create-macro';
import { defaultTrustCenter } from '@/lib/document/default-trust-center';
import { deleteMacro } from '@/lib/document/delete-macro';
import { deserializeMacroLibrary } from '@/lib/document/deserialize-macro-library';
import {
  AUTO_MACRO_NAMES,
  DOCUMENT_EVENTS,
  type DocumentMacro,
  MACRO_SECURITY_LEVELS,
  MACRO_STEP_KINDS,
  type MacroDebugSession,
  type MacroLibrary,
  type MacroRecorder,
  type MacroSecurityLevel,
  type MacroStep,
  type MacroStore,
  OFFICE_SCRIPTS_STATUS,
  type TrustCenter,
  VBA_STATUS,
} from '@/lib/document/macros';
import { organizerTransfer } from '@/lib/document/organizer-transfer';
import { pauseRecording } from '@/lib/document/pause-recording';
import { recordStep } from '@/lib/document/record-step';
import { resumeRecording } from '@/lib/document/resume-recording';
import { runMacro } from '@/lib/document/run-macro';
import { serializeMacroLibrary } from '@/lib/document/serialize-macro-library';
import { setRelativeReferences } from '@/lib/document/set-relative-references';
import { startDebugSession } from '@/lib/document/start-debug-session';
import { startRecording } from '@/lib/document/start-recording';
import { stepInto } from '@/lib/document/step-into';
import { stopRecording } from '@/lib/document/stop-recording';
import { upsertMacro } from '@/lib/document/upsert-macro';
import { validateMacroName } from '@/lib/document/validate-macro-name';
import { validateMacroStep } from '@/lib/document/validate-macro-step';

export const MACROS_SETTINGS_KEY = 'dockflow-document-macros';
export const MACRO_TRUST_KEY = 'dockflow-document-macro-trust';

function loadLibrary(): MacroLibrary {
  try {
    return deserializeMacroLibrary(readScopedMirror(MACROS_SETTINGS_KEY) ?? '{}');
  } catch {
    return deserializeMacroLibrary('{}');
  }
}

function loadTrust(): TrustCenter {
  try {
    const parsed = JSON.parse(readScopedMirror(MACRO_TRUST_KEY) ?? '{}') as Partial<TrustCenter>;
    return { ...defaultTrustCenter(), ...parsed };
  } catch {
    return defaultTrustCenter();
  }
}

/** Executes one declarative step through ordinary editor commands. */
export function executeMacroStep(editor: Editor, step: MacroStep): void {
  const chain = editor.chain().focus();
  switch (step.kind) {
    case 'insert-text':
      chain.insertContent(step.text).run();
      return;
    case 'replace-all': {
      const text = editor.state.doc.textContent;
      if (!text.includes(step.find)) return;
      // Replace via document text positions, last match first.
      const positions: number[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text) {
          let index = node.text.indexOf(step.find);
          while (index >= 0) {
            positions.push(pos + index);
            index = node.text.indexOf(step.find, index + step.find.length);
          }
        }
        return true;
      });
      for (const from of positions.reverse()) {
        editor
          .chain()
          .insertContentAt({ from, to: from + step.find.length }, step.replace)
          .run();
      }
      return;
    }
    case 'toggle-mark':
      if (step.mark === 'bold') chain.toggleBold().run();
      else if (step.mark === 'italic') chain.toggleItalic().run();
      else chain.toggleUnderline().run();
      return;
    case 'set-alignment':
      chain.setTextAlign(step.alignment).run();
      return;
    case 'set-heading':
      if (step.level === 0) chain.setParagraph().run();
      else chain.setHeading({ level: step.level }).run();
      return;
    case 'insert-page-break': {
      const type = editor.isActive('heading') ? 'heading' : 'paragraph';
      chain.splitBlock().updateAttributes(type, { pageBreakBefore: true }).run();
      return;
    }
    case 'insert-field':
      chain
        .insertContent({
          type: 'field',
          attrs: { instruction: step.instruction, result: '', locked: false },
        })
        .run();
      return;
  }
}

/**
 * Word Macros dialog + Organizer + Trust Center equivalent (§20):
 * run / step into / edit / create / delete, record with pause and
 * relative references, store transfer, security level gate.
 * Form follows function.
 */
export function DocumentMacrosBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const [library, setLibrary] = useState<MacroLibrary>(loadLibrary);
  const [trust, setTrust] = useState<TrustCenter>(loadTrust);
  const [name, setName] = useState('');
  const [store, setStore] = useState<MacroStore>('document');
  const [description, setDescription] = useState('');
  const [keyboard, setKeyboard] = useState('');
  const [recorder, setRecorder] = useState<MacroRecorder | null>(null);
  const [recordText, setRecordText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editSteps, setEditSteps] = useState('');
  const [debug, setDebug] = useState<MacroDebugSession | null>(null);
  const [status, setStatus] = useState('');

  const macros = useMemo(
    () => [...library.document, ...library.template, ...library.global],
    [library],
  );

  const saveLibrary = (next: MacroLibrary) => {
    setLibrary(next);
    try {
      writeScopedMirror(MACROS_SETTINGS_KEY, serializeMacroLibrary(next));
    } catch {
      // Storage full/blocked: library stays in memory for the session.
    }
  };

  const saveTrust = (next: TrustCenter) => {
    setTrust(next);
    try {
      writeScopedMirror(MACRO_TRUST_KEY, JSON.stringify(next));
    } catch {
      // See above.
    }
  };

  const run = (macro: DocumentMacro, enableContent = false) => {
    const decision = canRunMacro(trust, macro);
    if (!decision.allowed && !(enableContent && decision.prompt)) {
      setStatus(
        decision.prompt
          ? `${decision.reason} — ${t('document.macrosEnableContent', 'Enable content')}`
          : decision.reason,
      );
      return;
    }
    const result = runMacro(macro, (step) => executeMacroStep(editor, step));
    setStatus(
      result.error ?? `${macro.name}: ${result.executed} ${t('document.macrosSteps', 'steps')}`,
    );
  };

  const beginRecording = () => {
    try {
      setRecorder(
        startRecording({
          name,
          store,
          description,
          keyboard: keyboard || null,
          button: null,
        }),
      );
      setStatus(t('document.macrosRecording', 'Recording…'));
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : 'Invalid macro name');
    }
  };

  const finishRecording = () => {
    if (!recorder) return;
    saveLibrary(upsertMacro(library, stopRecording(recorder)));
    setRecorder(null);
    setStatus(`${recorder.name}: ${recorder.steps.length} ${t('document.macrosSteps', 'steps')}`);
  };

  const createEmpty = () => {
    const error = validateMacroName(name);
    if (error) {
      setStatus(error);
      return;
    }
    saveLibrary(
      upsertMacro(
        library,
        createMacro({ name, store, description, keyboard: keyboard || null, steps: [] }),
      ),
    );
  };

  const saveEdit = (macro: DocumentMacro) => {
    try {
      const parsed = JSON.parse(editSteps) as unknown[];
      if (!Array.isArray(parsed) || !parsed.every(validateMacroStep)) {
        setStatus(
          t('document.macrosInvalidSteps', 'Steps must be allowed macro steps (JSON array)'),
        );
        return;
      }
      saveLibrary(upsertMacro(library, { ...macro, steps: parsed as MacroStep[] }));
      setEditing(null);
    } catch {
      setStatus(t('document.macrosInvalidSteps', 'Steps must be allowed macro steps (JSON array)'));
    }
  };

  return (
    <div className="flex max-h-80 flex-col gap-2 border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.macros', 'Macros')}</span>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('document.macrosName', 'Macro name')}
          className="h-7 w-36 text-xs"
        />
        <select
          aria-label={t('document.macrosStore', 'Store in')}
          value={store}
          onChange={(event) => setStore(event.target.value as MacroStore)}
          className="h-7 rounded border border-border bg-transparent text-xs"
        >
          <option value="document">{t('document.macrosStoreDocument', 'This document')}</option>
          <option value="template">{t('document.macrosStoreTemplate', 'Template')}</option>
          <option value="global">
            {t('document.macrosStoreGlobal', 'All documents (global)')}
          </option>
        </select>
        <Input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t('document.macrosDescription', 'Description')}
          className="h-7 w-40 text-xs"
        />
        <Input
          value={keyboard}
          onChange={(event) => setKeyboard(event.target.value)}
          placeholder={t('document.macrosKeyboard', 'Assign keyboard, e.g. Ctrl+Alt+Q')}
          className="h-7 w-44 text-xs"
        />
        <Button type="button" variant="outline" size="sm" onClick={createEmpty}>
          {t('document.macrosCreate', 'Create')}
        </Button>
        {recorder ? (
          <>
            <Input
              value={recordText}
              onChange={(event) => setRecordText(event.target.value)}
              placeholder={t('document.macrosRecordText', 'Text to record')}
              className="h-7 w-36 text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRecorder(recordStep(recorder, { kind: 'insert-text', text: recordText }))
              }
            >
              {t('document.macrosRecordInsert', 'Record insert')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRecorder(recordStep(recorder, { kind: 'toggle-mark', mark: 'bold' }))
              }
            >
              {t('document.macrosRecordBold', 'Record bold')}
            </Button>
            {recorder.state === 'recording' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRecorder(pauseRecording(recorder))}
              >
                {t('document.macrosPause', 'Pause recording')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRecorder(resumeRecording(recorder))}
              >
                {t('document.macrosResume', 'Resume recording')}
              </Button>
            )}
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={recorder.relativeReferences}
                onChange={(event) =>
                  setRecorder(setRelativeReferences(recorder, event.target.checked))
                }
              />
              {t('document.macrosRelative', 'Relative references')}
            </label>
            <Button type="button" variant="outline" size="sm" onClick={finishRecording}>
              {t('document.macrosStop', 'Stop recording')} ({recorder.steps.length})
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={beginRecording}>
            {t('document.macrosRecord', 'Record macro')}
          </Button>
        )}
        <select
          aria-label={t('document.macrosSecurity', 'Macro security')}
          value={trust.level}
          onChange={(event) =>
            saveTrust({ ...trust, level: event.target.value as MacroSecurityLevel })
          }
          className="h-7 rounded border border-border bg-transparent text-xs"
        >
          {MACRO_SECURITY_LEVELS.map((level) => (
            <option key={level.id} value={level.id}>
              {level.label}
            </option>
          ))}
        </select>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} />
        </Button>
      </div>
      {status ? <p className="text-xs text-muted-foreground">{status}</p> : null}
      <div className="min-h-0 flex-1 overflow-auto">
        {macros.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('document.macrosNone', 'No macros. Record or create one.')}
          </p>
        ) : (
          <table className="w-full text-xs">
            <tbody>
              {macros.map((macro) => (
                <tr key={`${macro.store}:${macro.name}`} className="border-b border-border/50">
                  <td className="py-1 pe-2 font-medium">{macro.name}</td>
                  <td className="py-1 pe-2 text-muted-foreground">
                    {macro.store} · {macro.steps.length} {t('document.macrosSteps', 'steps')}
                    {macro.keyboard ? ` · ${macro.keyboard}` : ''}
                    {macro.description ? ` · ${macro.description}` : ''}
                  </td>
                  <td className="py-1">
                    <div className="flex flex-wrap gap-1">
                      <Button type="button" variant="outline" size="sm" onClick={() => run(macro)}>
                        {t('document.macrosRun', 'Run')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => run(macro, true)}
                      >
                        {t('document.macrosEnableContent', 'Enable content')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const session =
                            debug?.macroName === macro.name && !debug.done
                              ? debug
                              : startDebugSession(macro);
                          const next = stepInto(session, macro, (step) =>
                            executeMacroStep(editor, step),
                          );
                          setDebug(next);
                          setStatus(
                            `${macro.name}: ${next.nextIndex}/${macro.steps.length}${next.done ? ' ✓' : ''}`,
                          );
                        }}
                      >
                        {t('document.macrosStepInto', 'Step into')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditing(macro.name);
                          setEditSteps(JSON.stringify(macro.steps, null, 2));
                        }}
                      >
                        {t('document.macrosEdit', 'Edit')}
                      </Button>
                      <select
                        aria-label={t('document.macrosOrganizer', 'Organizer: copy/move to')}
                        defaultValue=""
                        onChange={(event) => {
                          const value = event.target.value as MacroStore | '';
                          if (value) {
                            saveLibrary(organizerTransfer(library, macro.name, value, false));
                          }
                          event.target.value = '';
                        }}
                        className="h-7 rounded border border-border bg-transparent text-xs"
                      >
                        <option value="">
                          {t('document.macrosOrganizer', 'Organizer: copy to…')}
                        </option>
                        <option value="document">
                          {t('document.macrosStoreDocument', 'This document')}
                        </option>
                        <option value="template">
                          {t('document.macrosStoreTemplate', 'Template')}
                        </option>
                        <option value="global">
                          {t('document.macrosStoreGlobal', 'All documents (global)')}
                        </option>
                      </select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => saveLibrary(deleteMacro(library, macro.name))}
                      >
                        {t('document.macrosDelete', 'Delete')}
                      </Button>
                    </div>
                    {editing === macro.name ? (
                      <div className="mt-1 flex flex-col gap-1">
                        <textarea
                          aria-label={t('a11y.macroSteps')}
                          value={editSteps}
                          onChange={(event) => setEditSteps(event.target.value)}
                          rows={6}
                          className="w-full rounded border border-border bg-transparent p-1 font-mono text-xs"
                        />
                        <div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => saveEdit(macro)}
                          >
                            {t('document.macrosSaveSteps', 'Save steps')}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('document.macrosStepKinds', 'Step kinds')}: {MACRO_STEP_KINDS.join(' · ')}
      </p>
      <p className="text-xs text-muted-foreground">
        {t('document.macrosAutoNames', 'Auto macros')}: {AUTO_MACRO_NAMES.join(' · ')} —{' '}
        {t('document.macrosEvents', 'Document events')}: {DOCUMENT_EVENTS.join(' · ')}
      </p>
      <p className="text-xs text-muted-foreground">{VBA_STATUS}</p>
      <p className="text-xs text-muted-foreground">{OFFICE_SCRIPTS_STATUS}</p>
    </div>
  );
}
