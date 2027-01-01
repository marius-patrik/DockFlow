import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

async function fileBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Slice 24 panel section: error, empty & edge states (§39) — edge-case
 * catalogue with the choices each state offers, document health report
 * for the open document, recover-open for corrupt/truncated files, and
 * verify-all probes. Diagnosis/salvage/health decoding is server-side
 * via image.* (auto-MCP); the client only sends bytes. */
export function EdgeStatesSection({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const catalogue = useQuery(trpc.image.edgeCatalogue.queryOptions(query ? { query } : undefined));
  const health = useQuery({
    ...trpc.image.documentHealth.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyEdgeStates.queryOptions(), enabled: false });
  const recover = useMutation(
    trpc.image.recoverOpen.mutationOptions({
      onSuccess: (result) => {
        setNote(
          result.doc
            ? `${result.diagnosis.message} Opened “${result.doc.name}” (salvaged: ${result.salvaged}) — find it in the document list.`
            : `${result.diagnosis.message} Choices: ${result.diagnosis.choices.join(' / ')}`,
        );
        onDone();
      },
      onError: (error) => setNote(error.message),
    }),
  );

  return (
    <details>
      <summary className="cursor-pointer font-medium">Error, empty &amp; edge states</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.cases} edge cases ({catalogue.data.summary.handled} handled,{' '}
            {catalogue.data.summary.status} status) — every refusal names the problem and offers
            choices, never a silent no-op.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search edge cases"
            className={inputCls}
            placeholder="Search edge cases…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void health.refetch().then((r) => {
                if (r.data)
                  setNote(
                    r.data.findings.length
                      ? `${r.data.findings.length} health finding(s) across ${r.data.layersChecked} layers`
                      : `No health findings across ${r.data.layersChecked} layers`,
                  );
              })
            }
          >
            Document health
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} edge states`);
              })
            }
          >
            Verify edge states
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        {(health.data?.findings ?? []).map((finding) => (
          <div key={`${finding.id}-${finding.layerId ?? ''}-${finding.message}`} className={rowCls}>
            <span
              className={
                finding.severity === 'error'
                  ? 'text-destructive'
                  : finding.severity === 'warning'
                    ? 'text-warning'
                    : 'opacity-60'
              }
            >
              {finding.severity}
            </span>
            <span>{finding.message}</span>
            <span className="opacity-60">Choices: {finding.choices.join(' / ')}</span>
          </div>
        ))}
        <label className={rowCls}>
          Recover-open a corrupt or truncated file
          <input
            aria-label="Recover-open file"
            type="file"
            className="text-xs"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void fileBase64(file).then((dataBase64) =>
                  recover.mutate({ name: file.name, dataBase64 }),
                );
            }}
          />
        </label>
        <div className="max-h-48 overflow-auto">
          {(catalogue.data?.cases ?? []).map((edgeCase) => (
            <div key={edgeCase.id} className={rowCls}>
              <span className="font-medium">{edgeCase.label}</span>
              <span className="opacity-60">{edgeCase.group}</span>
              {edgeCase.status === 'status' && <span className="opacity-60">status</span>}
              <span className="opacity-60">{edgeCase.detail}</span>
              <span className="opacity-60">Choices: {edgeCase.choices.join(' / ')}</span>
            </div>
          ))}
        </div>
        <div className="max-h-48 overflow-auto">
          {(verifyQuery.data?.results ?? []).map((result) => (
            <div key={result.id} className={rowCls}>
              <span className={result.pass ? 'text-success' : 'text-destructive'}>
                {result.pass ? '✓' : '✗'}
              </span>
              <span className="font-medium">{result.id}</span>
              <span className="opacity-60">{result.evidence}</span>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
