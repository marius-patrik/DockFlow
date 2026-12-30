import { useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { writeClipboardText } from '@/lib/clipboard/write-clipboard-text';
import { getBindingOverrides } from '@/lib/get-binding-overrides';
import { getSettingsValues } from '@/lib/get-settings-values';
import { getWhenClauseOverrides } from '@/lib/get-when-clause-overrides';
import { applyKeybindingsEntries } from '@/lib/keybindings-json/apply-keybindings-entries';
import { keybindingsJsonSchema } from '@/lib/keybindings-json/keybindings-json-schema';
import { parseKeybindingsJson } from '@/lib/keybindings-json/parse-keybindings-json';
import { serializeKeybindingsJson } from '@/lib/keybindings-json/serialize-keybindings-json';
import { stripJsonc } from '@/lib/keybindings-json/strip-jsonc';
import { listCommands } from '@/lib/list-commands';
import { parseKeybindingOverrides, parseProfileState } from '@/lib/theme-stack';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { whenClauseFor } from '@/lib/when-clause-for';

function baseBindings() {
  const defaults: Record<string, string> = {};
  for (const command of listCommands()) defaults[command.id] = command.defaultBinding;
  const stack = parseKeybindingOverrides(
    parseProfileState(getSettingsValues()['appearance.profileState']).base['keybindings.overrides'],
  );
  return { defaults, stack };
}

function exportText(): string {
  const overrides = getBindingOverrides();
  const whenClauses = getWhenClauseOverrides();
  const effectiveWhenClauses: Record<string, string> = {};
  for (const commandId of [...Object.keys(overrides), ...Object.keys(whenClauses)]) {
    effectiveWhenClauses[commandId] = whenClauseFor(commandId);
  }
  return serializeKeybindingsJson(
    { overrides, whenClauses },
    { ...baseBindings(), effectiveWhenClauses },
    /Mac|iPhone|iPad/.test(navigator.platform),
  );
}

/**
 * keybindings.json view (.agents/notes/plans/vscode-keybindings-json.md): the
 * user keybinding layer as a VS Code-format document with live schema
 * validation. Apply replaces the user layer through the same settings
 * records the list editor writes.
 */
export function KeybindingsJsonEditor() {
  useKeybindingsVersion();
  const [text, setText] = useState(exportText);
  const [appliedNotes, setAppliedNotes] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const known = useMemo(() => new Set(listCommands().map((command) => command.id)), []);
  const result = useMemo(() => parseKeybindingsJson(text, known), [text, known]);

  const apply = () => {
    if (result.errors.length > 0) return;
    const layer = applyKeybindingsEntries(result.entries, baseBindings());
    updateSettingsValues({
      'keybindings.overrides': layer.overrides,
      'keybindings.whenClauses': layer.whenClauses,
    });
    setAppliedNotes([
      `Applied ${result.entries.length} ${result.entries.length === 1 ? 'entry' : 'entries'} as your keybinding layer.`,
      ...layer.notes,
    ]);
  };
  const format = () => {
    try {
      setText(`${JSON.stringify(JSON.parse(stripJsonc(text)), null, 2)}\n`);
    } catch {
      // Invalid JSON stays as typed; the error list already says why.
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'keybindings.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setText(await file.text());
    setAppliedNotes([]);
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Your keybindings as a VS Code <code>keybindings.json</code> document (comments and trailing
        commas welcome). Entries apply in order over the active profile;{' '}
        <code>"command": "-id"</code> removes a binding. Applying replaces your layer — profile
        bindings you do not mention stay.
      </p>
      <Textarea
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setAppliedNotes([]);
        }}
        aria-label="keybindings.json"
        aria-invalid={result.errors.length > 0}
        spellCheck={false}
        className="min-h-80 font-mono text-xs"
      />
      {result.errors.length > 0 ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Fix these before applying</AlertTitle>
          <AlertDescription>
            <ul className="list-inside list-disc">
              {result.errors.map((error) => (
                <li key={error} className="font-mono text-xs">
                  {error}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {result.warnings.length > 0 ? (
        <Alert role="status">
          <AlertTitle>Warnings</AlertTitle>
          <AlertDescription>
            <ul className="list-inside list-disc">
              {result.warnings.map((warning) => (
                <li key={warning} className="font-mono text-xs">
                  {warning}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {appliedNotes.length > 0 ? (
        <Alert role="status">
          <AlertDescription>{appliedNotes.join(' ')}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={result.errors.length > 0} onClick={apply}>
          Apply
        </Button>
        <Button size="sm" variant="outline" onClick={format}>
          Format
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setText(exportText());
            setAppliedNotes([]);
          }}
        >
          Reload from current bindings
        </Button>
        <Button size="sm" variant="outline" onClick={download}>
          Download keybindings.json
        </Button>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          Import from file…
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Import keybindings.json file"
          onChange={(event) => void importFile(event.target.files?.[0])}
        />
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            void writeClipboardText(JSON.stringify(keybindingsJsonSchema, null, 2), {
              history: false,
            })
          }
        >
          Copy JSON Schema
        </Button>
      </div>
    </div>
  );
}
