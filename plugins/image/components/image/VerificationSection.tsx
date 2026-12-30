import { Button } from '@dockflow/lib/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 19 panel section: verification matrices (§34) — blend modes vs
 * reference formulas, adjustment reference cases, export matrix, panel
 * inventory and document-size tiers, run server-side against the real
 * engine with per-case evidence. Everything via image.* (auto-MCP). */
export function VerificationSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const [note, setNote] = useState('');
  const catalogue = useQuery(trpc.image.verificationCatalogue.queryOptions());
  const verifyQuery = useQuery({
    ...trpc.image.verifyMatrices.queryOptions(),
    enabled: false,
  });
  void doc;

  return (
    <details>
      <summary className="cursor-pointer font-medium">Verification matrices</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.sections.map((s) => `${s.label} (${s.cases})`).join(' · ')}
          </div>
        )}
        <div className={rowCls}>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) {
                  const passed = r.data.sections.reduce((n, s) => n + s.passed, 0);
                  const failed = r.data.sections.reduce((n, s) => n + s.failed, 0);
                  const status = r.data.sections.reduce((n, s) => n + s.statusOnly, 0);
                  setNote(`Verified ${passed} cases, ${failed} failed, ${status} status-only`);
                }
              })
            }
          >
            Run verification matrices
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        <div className="max-h-72 overflow-auto">
          {(verifyQuery.data?.sections ?? []).map((section) => (
            <div key={section.section}>
              <div className="text-xs font-medium">
                {section.section}: {section.passed} pass · {section.failed} fail ·{' '}
                {section.statusOnly} status
              </div>
              {section.results.map((result) => (
                <div key={result.id} className={rowCls}>
                  <span
                    className={
                      result.status === 'status'
                        ? 'text-warning'
                        : result.pass
                          ? 'text-success'
                          : 'text-destructive'
                    }
                  >
                    {result.status === 'status' ? '◐' : result.pass ? '✓' : '✗'}
                  </span>
                  <span className="font-medium">{result.label}</span>
                  <span className="opacity-60">{result.evidence}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
