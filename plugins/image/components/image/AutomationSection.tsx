import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'w-full rounded border bg-transparent px-1 py-0.5 text-xs';

function download(name: string, content: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
const b64Bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Slice 11 panel section: actions (sets, button mode, playback, stops,
 * conditionals), batch / Image Processor, droplets, sandboxed scripting,
 * script events, declarative plugins, contact sheet / picture package /
 * PDF presentation. All execution is server-side (image.* MCP). */
export function AutomationSection({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const onSuccess = { onSuccess: onDone };
  const state = useQuery(trpc.image.automationState.queryOptions({ id: doc.id }));
  const [buttonMode, setButtonMode] = useState(false);
  const [confirmStops, setConfirmStops] = useState(false);
  const [mode, setMode] = useState<'accelerated' | 'step-by-step' | 'pause'>('accelerated');
  const [script, setScript] = useState(
    'console.log(app.activeDocument.name);\napp.activeDocument.adjust({ saturation: 0.2 });',
  );
  const [importText, setImportText] = useState('');
  const [importSubmitted, setImportSubmitted] = useState(false);
  const [log, setLog] = useState<{ id: string; text: string }[]>([]);
  const showLog = (lines: string[]) =>
    setLog(lines.map((text, at) => ({ id: `${at}-${text}`, text })));
  const [expanded, setExpanded] = useState<string | null>(null);

  const play = useMutation(
    trpc.image.playAction.mutationOptions({
      onSuccess: (r) => {
        showLog([...r.log, ...r.warnings, ...(r.stoppedAt ? [`Stopped: ${r.stoppedAt}`] : [])]);
        onDone();
      },
    }),
  );
  const saveAutomation = useMutation(trpc.image.saveAutomation.mutationOptions(onSuccess));
  const exportSet = useMutation(trpc.image.exportActionSet.mutationOptions());
  const importSet = useMutation(trpc.image.importActionSet.mutationOptions(onSuccess));
  const batch = useMutation(trpc.image.batchProcess.mutationOptions());
  const runScript = useMutation(
    trpc.image.runScript.mutationOptions({
      onSuccess: (r) => {
        showLog([...r.log, `Operations: ${r.operations.join(', ') || 'none'}`]);
        onDone();
      },
    }),
  );
  const contact = useMutation(trpc.image.contactSheet.mutationOptions());
  const pkg = useMutation(trpc.image.picturePackage.mutationOptions());
  const presentation = useMutation(trpc.image.pdfPresentation.mutationOptions());

  const importErrors = importSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'image-automation-import-text',
            label: 'Action set to import',
            value: importText,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitImport = () => {
    setImportSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'image-automation-import-text',
          label: 'Action set to import',
          value: importText,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    importSet.mutate({ id: doc.id, content: importText });
  };

  const ownSets = state.data?.automation.actionSets ?? [];
  const sampleSets = state.data?.sampleSets ?? [];
  const droplets = state.data?.automation.droplets ?? [];
  const plugins = state.data?.automation.plugins ?? [];

  return (
    <div className="space-y-2 border-t pt-2">
      <div className="text-xs font-semibold">Actions &amp; automation</div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          size="sm"
          variant={buttonMode ? 'default' : 'outline'}
          onClick={() => setButtonMode(!buttonMode)}
        >
          Button mode
        </Button>
        <select
          className="rounded border bg-transparent px-1 py-0.5 text-xs"
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
          aria-label="Playback mode"
        >
          <option value="accelerated">Accelerated</option>
          <option value="step-by-step">Step by step</option>
          <option value="pause">Pause</option>
        </select>
        <label className={labelCls}>
          <input
            type="checkbox"
            checked={confirmStops}
            onChange={(e) => setConfirmStops(e.target.checked)}
          />{' '}
          Continue past stops
        </label>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            saveAutomation.mutate({
              id: doc.id,
              automation: { ...state.data?.automation, actionSets: [...ownSets, ...sampleSets] },
            })
          }
        >
          Load sample actions
        </Button>
      </div>

      {[...ownSets, ...sampleSets].map((set) => (
        <div key={set.id} className="space-y-1">
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium">{set.name}</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                const r = await exportSet.mutateAsync({ id: doc.id, setId: set.id });
                download(r.name, r.content, 'text/plain');
              }}
            >
              Export .atn
            </Button>
          </div>
          <div className={buttonMode ? 'flex flex-wrap gap-1' : 'space-y-1'}>
            {set.actions.map((action) => (
              <div key={action.id}>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant={buttonMode ? 'default' : 'outline'}
                    style={action.color ? { borderColor: action.color } : undefined}
                    onClick={() =>
                      play.mutate({
                        id: doc.id,
                        actionId: action.id,
                        mode,
                        confirmStops,
                        useSampleSets: true,
                      })
                    }
                  >
                    ▶ {action.name}
                    {action.functionKey ? ` (${action.functionKey})` : ''}
                  </Button>
                  {!buttonMode && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setExpanded(expanded === action.id ? null : action.id)}
                    >
                      {expanded === action.id ? 'Hide steps' : `${action.steps.length} steps`}
                    </Button>
                  )}
                </div>
                {!buttonMode && expanded === action.id && (
                  <ul className="ms-3 list-disc text-caption opacity-80">
                    {action.steps.map((s) => (
                      <li key={s.id}>
                        {s.enabled ? '' : '(off) '}
                        {s.label}
                        {s.modal ? ' · modal' : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      <FormErrorSummary errors={importErrors} />
      <label className="grid gap-0.5" htmlFor="image-automation-import-text">
        <span className={labelCls}>
          Action set to import
          <RequiredMark />
        </span>
        <textarea
          id="image-automation-import-text"
          className={inputCls}
          rows={2}
          placeholder="Paste an exported .atn action set to import"
          aria-required
          aria-invalid={importErrors[0] ? true : undefined}
          aria-describedby={importErrors[0] ? 'image-automation-import-text-error' : undefined}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && submitImport()}
        />
        {importErrors[0] ? (
          <span id="image-automation-import-text-error" className="text-xs text-destructive">
            {importErrors[0].message}
          </span>
        ) : null}
      </label>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" disabled={importSet.isPending} onClick={submitImport}>
          Import action set
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const r = await batch.mutateAsync({
              ids: [doc.id],
              formats: [
                { format: 'jpeg', quality: 85, resizeToFit: { width: 1024, height: 1024 } },
                { format: 'psd' },
                { format: 'tiff' },
              ],
              nameTemplate: '{name}-{serial}',
            });
            for (const f of r.files)
              download(f.name, b64Bytes(f.dataBase64), 'application/octet-stream');
            showLog([
              `Image Processor: ${r.files.length} files`,
              ...r.errors.map((e) => `${e.source}: ${e.message}`),
            ]);
          }}
        >
          Image Processor (JPEG+PSD+TIFF)
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const r = await contact.mutateAsync({ ids: [doc.id], columns: 4, labels: true });
            download(r.name, b64Bytes(r.pngBase64), 'image/png');
          }}
        >
          Contact sheet
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const r = await pkg.mutateAsync({
              id: doc.id,
              sizes: [
                { width: 500, height: 375, count: 2 },
                { width: 240, height: 180, count: 4 },
              ],
            });
            download(r.name, b64Bytes(r.pngBase64), 'image/png');
          }}
        >
          Picture package
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const r = await presentation.mutateAsync({ ids: [doc.id] });
            download(r.name, b64Bytes(r.dataBase64), 'application/pdf');
          }}
        >
          PDF presentation
        </Button>
      </div>
      {(droplets.length > 0 || plugins.length > 0) && (
        <div className={labelCls}>
          {droplets.length} droplets · {plugins.length} plugins (
          {plugins.map((p) => `${p.name} ${p.version}`).join(', ')})
        </div>
      )}

      <div className="text-xs font-medium">Script</div>
      <textarea
        className={`${inputCls} font-mono`}
        rows={3}
        value={script}
        onChange={(e) => setScript(e.target.value)}
        aria-label="Image script"
      />
      <Button size="sm" variant="outline" onClick={() => runScript.mutate({ id: doc.id, script })}>
        Run script
      </Button>
      {log.length > 0 && (
        <ul className="max-h-28 overflow-auto text-caption opacity-80">
          {log.map((line) => (
            <li key={line.id}>{line.text}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
