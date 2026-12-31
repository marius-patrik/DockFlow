import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { canRunMacro } from '../../functions/can-run-macro';
import { createMacro } from '../../functions/create-macro';
import { defaultTrustCenter } from '../../functions/default-trust-center';
import { deleteMacro } from '../../functions/delete-macro';
import { deserializeMacroLibrary } from '../../functions/deserialize-macro-library';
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
} from '../../functions/macros';
import { organizerTransfer } from '../../functions/organizer-transfer';
import { pauseRecording } from '../../functions/pause-recording';
import { recordStep } from '../../functions/record-step';
import { resumeRecording } from '../../functions/resume-recording';
import { runMacro } from '../../functions/run-macro';
import { serializeMacroLibrary } from '../../functions/serialize-macro-library';
import { setRelativeReferences } from '../../functions/set-relative-references';
import { startDebugSession } from '../../functions/start-debug-session';
import { startRecording } from '../../functions/start-recording';
import { stepInto } from '../../functions/step-into';
import { stopRecording } from '../../functions/stop-recording';
import { upsertMacro } from '../../functions/upsert-macro';
import { validateMacroName } from '../../functions/validate-macro-name';
import { validateMacroStep } from '../../functions/validate-macro-step';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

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
        <ChoiceSelect
          aria-label={t('document.macrosStore', 'Store in')}
          value={store}
          onValueChange={(event) => setStore(event as MacroStore)}
          className="h-7 rounded border border-border bg-transparent text-xs"
        >
          <option value="document">{t('document.macrosStoreDocument', 'This document')}</option>
          <option value="template">{t('document.macrosStoreTemplate', 'Template')}</option>
          <option value="global">
            {t('document.macrosStoreGlobal', 'All documents (global)')}
          </option>
        </ChoiceSelect>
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
              <Checkbox
                checked={recorder.relativeReferences}
                onCheckedChange={(event) => setRecorder(setRelativeReferences(recorder, event))}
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
        <ChoiceSelect
          aria-label={t('document.macrosSecurity', 'Macro security')}
          value={trust.level}
          onValueChange={(event) => saveTrust({ ...trust, level: event as MacroSecurityLevel })}
          className="h-7 rounded border border-border bg-transparent text-xs"
        >
          {MACRO_SECURITY_LEVELS.map((level) => (
            <option key={level.id} value={level.id}>
              {level.label}
            </option>
          ))}
        </ChoiceSelect>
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
                      <ChoiceSelect
                        aria-label={t('document.macrosOrganizer', 'Organizer: copy/move to')}
                        defaultValue=""
                        onValueChange={(event) => {
                          const value = event as MacroStore | '';
                          if (value) {
                            saveLibrary(organizerTransfer(library, macro.name, value, false));
                          }
                          event = '';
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
                      </ChoiceSelect>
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
                        <Textarea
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
