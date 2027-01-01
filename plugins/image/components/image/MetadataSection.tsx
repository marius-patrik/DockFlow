import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
type Policy = 'none' | 'copyright' | 'contact' | 'all';
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 28 panel section: metadata & File Info verification (§43) —
 * XMP/EXIF/IPTC report, export metadata policies with real embedded
 * JPEG/PNG download, verify-all probes. All processing is
 * server-side via image.* (auto-MCP); the client renders reports. */
export function MetadataSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [policy, setPolicy] = useState<Policy>('copyright');
  const catalogue = useQuery(
    trpc.image.metadataCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.metadataReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyMetadata.queryOptions(), enabled: false });
  const exportJpeg = useQuery({
    ...trpc.image.exportWithMetadata.queryOptions({ id: doc.id, format: 'jpeg', policy }),
    enabled: false,
  });
  const exportPng = useQuery({
    ...trpc.image.exportWithMetadata.queryOptions({ id: doc.id, format: 'png', policy }),
    enabled: false,
  });

  const download = (
    result: { base64: string; bytes: number; keptFields: string[] } | undefined,
    format: 'jpeg' | 'png',
  ) => {
    if (!result) return;
    const bytes = Uint8Array.from(atob(result.base64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(
      new Blob([bytes], { type: format === 'jpeg' ? 'image/jpeg' : 'image/png' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${doc.name}.${format === 'jpeg' ? 'jpg' : 'png'}`;
    link.click();
    URL.revokeObjectURL(url);
    setNote(
      `Exported ${format.toUpperCase()} ${result.bytes} bytes, policy ${policy} kept ${result.keptFields.length} fields`,
    );
  };

  return (
    <details>
      <summary className="cursor-pointer font-medium">Metadata &amp; File Info</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.cases} metadata checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — XMP, EXIF camera/GPS, IPTC,
            JPEG/PNG embedding, export policies, templates, provenance.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search metadata checks"
            className={inputCls}
            placeholder="Search metadata checks…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void report.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `XMP ${r.data.xmpBytes}B, EXIF ${r.data.exifBytes}B, IPTC ${r.data.iptcBytes}B; ` +
                      `${r.data.editLog.entries} edit-log entries; provenance ${r.data.provenance.chainHash}`,
                  );
              })
            }
          >
            File Info report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} metadata checks`);
              })
            }
          >
            Verify metadata
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        {query && catalogue.data && (
          <ul className="text-xs opacity-80">
            {catalogue.data.cases.map((item) => (
              <li key={item.id}>
                {item.group} — {item.title} ({item.status})
              </li>
            ))}
          </ul>
        )}
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            Export metadata
            <ChoiceSelect
              aria-label="Export metadata policy"
              className={inputCls}
              value={policy}
              onValueChange={(e) => setPolicy(e as Policy)}
            >
              <option value="none">None</option>
              <option value="copyright">Copyright only</option>
              <option value="contact">Copyright + contact</option>
              <option value="all">All</option>
            </ChoiceSelect>
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void exportJpeg.refetch().then((r) => download(r.data, 'jpeg'))}
          >
            Export JPEG
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void exportPng.refetch().then((r) => download(r.data, 'png'))}
          >
            Export PNG
          </Button>
          {report.data && (
            <span className="opacity-80">
              {report.data.policies
                .map((item) => `${item.policy}: ${item.keptFields.length} fields`)
                .join(' · ')}
            </span>
          )}
        </div>
        {report.data && (
          <ul className="text-xs opacity-80">
            <li>
              Title: {report.data.info.title ?? '—'} · Author: {report.data.info.author ?? '—'} ·
              Keywords: {report.data.info.keywords.join(', ') || '—'}
            </li>
            <li>
              Copyright: {report.data.info.copyrightStatus}
              {report.data.info.copyrightNotice ? ` — ${report.data.info.copyrightNotice}` : ''}
            </li>
            {report.data.editLog.session.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {verifyQuery.data && (
          <ul className="text-xs opacity-80">
            {verifyQuery.data.results.map((result) => (
              <li key={result.id}>
                {result.pass ? '✓' : '✗'} {result.title} — {result.evidence}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
