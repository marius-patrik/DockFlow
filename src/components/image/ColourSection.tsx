import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = RouterOutputs['image']['get'];
type Space = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 29 panel section: colour management & ICC verification
 * (§44) — binary ICC profiles, assign/convert policy, proof presets,
 * JPEG/PNG export with embedded profile, verify-all probes. All
 * processing is server-side via image.* (auto-MCP). */
export function ColourSection({ doc }: { doc: Doc }) {
  const trpc = useTRPC();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [space, setSpace] = useState<Space>('srgb');
  const catalogue = useQuery(
    trpc.image.colourCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.colourReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyColour.queryOptions(), enabled: false });
  const exportJpeg = useQuery({
    ...trpc.image.exportWithProfile.queryOptions({ id: doc.id, format: 'jpeg', space }),
    enabled: false,
  });
  const exportPng = useQuery({
    ...trpc.image.exportWithProfile.queryOptions({ id: doc.id, format: 'png', space }),
    enabled: false,
  });

  const download = (
    result:
      | { base64: string; bytes: number; profileName: string; profileBytes: number }
      | undefined,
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
      `Exported ${format.toUpperCase()} ${result.bytes} bytes with ${result.profileName} ICC (${result.profileBytes}B) embedded`,
    );
  };

  return (
    <details>
      <summary className="cursor-pointer font-medium">Colour management &amp; ICC</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} colour checks ({catalogue.data.summary.handled} handled,{' '}
            {catalogue.data.summary.partial} partial) — binary ICC profiles, JPEG APP2 / PNG iCCP
            embedding, assign vs convert, proof presets, gamut warning.
          </div>
        )}
        <div className={rowCls}>
          <input
            aria-label="Search colour checks"
            className={inputCls}
            placeholder="Search colour checks…"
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
                    `Working space ${r.data.workingSpace.name}; profile ${r.data.profile?.name ?? '—'} ` +
                      `${r.data.profile?.size ?? 0}B; ${r.data.mismatch.reason}`,
                  );
              })
            }
          >
            Colour report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} colour checks`);
              })
            }
          >
            Verify colour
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
            Embed profile
            <select
              aria-label="ICC working space"
              className={inputCls}
              value={space}
              onChange={(e) => setSpace(e.target.value as Space)}
            >
              <option value="srgb">sRGB</option>
              <option value="adobe-rgb">Adobe RGB (1998)</option>
              <option value="prophoto">ProPhoto RGB</option>
              <option value="display-p3">Display P3</option>
            </select>
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void exportJpeg.refetch().then((r) => download(r.data, 'jpeg'))}
          >
            Export JPEG + ICC
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void exportPng.refetch().then((r) => download(r.data, 'png'))}
          >
            Export PNG + ICC
          </Button>
        </div>
        {report.data && (
          <ul className="text-xs opacity-80">
            <li>Proof presets: {report.data.proofPresets.map((p) => p.name).join(' · ')}</li>
            <li>
              Policy: RGB {report.data.policy.rgb} · CMYK {report.data.policy.cmyk} · Gray{' '}
              {report.data.policy.gray}
            </li>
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
