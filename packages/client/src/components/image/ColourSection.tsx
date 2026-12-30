import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';

type Doc = RouterOutputs['image']['get'];
type Space = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 29 panel section: colour management & ICC verification
 * (§44) — binary ICC profiles, assign/convert policy, proof presets,
 * export with embedded profile, assign/convert, verify-all probes. All
 * processing is server-side via image.* (auto-MCP). */
export function ColourSection({ doc, onDone }: { doc: Doc; onDone?: (() => void) | undefined }) {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [space, setSpace] = useState<Space>('srgb');
  const [format, setFormat] = useState<'jpeg' | 'png' | 'psd' | 'tiff' | 'webp' | 'avif'>('jpeg');
  const [intent, setIntent] = useState<'perceptual' | 'relative' | 'saturation' | 'absolute'>(
    'relative',
  );
  const assignProfile = useMutation(
    trpc.image.assignProfile.mutationOptions({ onSuccess: () => onDone?.() }),
  );
  const convertProfile = useMutation(
    trpc.image.convertProfile.mutationOptions({ onSuccess: () => onDone?.() }),
  );
  const catalogue = useQuery(
    trpc.image.colourCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.colourReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyColour.queryOptions(), enabled: false });
  const download = async () => {
    const result = await client.image.exportWithProfile.query({ id: doc.id, format, space });
    if (!result) return;
    const bytes = Uint8Array.from(atob(result.base64), (char) => char.charCodeAt(0));
    const mime: Record<string, string> = {
      jpeg: 'image/jpeg',
      png: 'image/png',
      psd: 'image/vnd.adobe.photoshop',
      tiff: 'image/tiff',
      webp: 'image/webp',
      avif: 'image/avif',
    };
    const url = URL.createObjectURL(new Blob([bytes], { type: mime[format] }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${doc.name}.${format === 'jpeg' ? 'jpg' : format}`;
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
            {catalogue.data.summary.partial} partial) — binary ICC profiles,
            JPEG/PNG/PSD/TIFF/WebP/AVIF embedding, assign vs convert, proof presets, gamut warning.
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
          <select
            aria-label="ICC export format"
            className={inputCls}
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
          >
            <option value="jpeg">JPEG</option>
            <option value="png">PNG</option>
            <option value="psd">PSD</option>
            <option value="tiff">TIFF</option>
            <option value="webp">WebP</option>
            <option value="avif">AVIF</option>
          </select>
          <Button size="sm" variant="outline" onClick={() => void download()}>
            Export + ICC
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              assignProfile.mutate(
                { id: doc.id, profile: space },
                { onSuccess: () => setNote(`Assigned ${space}; pixel values unchanged`) },
              )
            }
          >
            Assign profile
          </Button>
          <select
            aria-label="Rendering intent"
            className={inputCls}
            value={intent}
            onChange={(e) => setIntent(e.target.value as typeof intent)}
          >
            <option value="relative">Relative</option>
            <option value="perceptual">Perceptual</option>
            <option value="saturation">Saturation</option>
            <option value="absolute">Absolute</option>
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              convertProfile.mutate(
                { id: doc.id, profile: space, intent },
                { onSuccess: () => setNote(`Converted to ${space} (${intent})`) },
              )
            }
          >
            Convert to profile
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
