import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 18 panel section: tool inventory verification (§33) — every
 * Photoshop tool with its group, shortcut, backing image.* procedures
 * and honest surface (canvas / section / status), plus a one-click
 * verification run that executes each tool's probe server-side and
 * shows per-tool pass/fail evidence. Everything via image.* (auto-MCP). */
export function ToolInventorySection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const inventory = useQuery(trpc.image.toolInventory.queryOptions(query ? { query } : undefined));
  const verifyQuery = useQuery({
    ...trpc.image.verifyTools.queryOptions(),
    enabled: false,
  });
  const results = verifyQuery.data?.results ?? [];
  const resultById = new Map(results.map((r) => [r.id, r]));
  const summary = inventory.data?.summary;
  void doc;

  return (
    <details>
      <summary className="cursor-pointer font-medium">Tool inventory &amp; verification</summary>
      <div className="mt-1 flex flex-col gap-1">
        {summary && (
          <div className="text-xs opacity-80">
            {summary.tools} tools in {summary.groups} groups — {summary.bySurface.canvas} canvas,{' '}
            {summary.bySurface.section} section, {summary.bySurface.status} status;{' '}
            {summary.withProcedures} backed by image.* procedures
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search tools"
            className={inputCls}
            placeholder="Search tool, group, shortcut, procedure…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data)
                  setNote(`Verified ${r.data.passed}/${r.data.passed + r.data.failed} tools`);
              })
            }
          >
            Verify all tools
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        {verifyQuery.data && (
          <div className="text-xs opacity-80">
            {verifyQuery.data.groups.map((g) => `${g.group} ${g.passed}/${g.tools}`).join(' · ')}
          </div>
        )}
        <div className="max-h-64 overflow-auto">
          {(inventory.data?.tools ?? []).map((tool) => {
            const result = resultById.get(tool.id);
            return (
              <div key={tool.id} className={rowCls}>
                <span className="font-medium">{tool.name}</span>
                <span className="opacity-60">
                  {tool.group} · {tool.shortcut} · {tool.surface}
                </span>
                <span className="opacity-60">{tool.procedures.join(', ') || '—'}</span>
                {tool.note && <span className="opacity-60">({tool.note})</span>}
                {result && (
                  <span className={result.pass ? 'text-success' : 'text-destructive'}>
                    {result.pass ? '✓' : '✗'} {result.evidence}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}
