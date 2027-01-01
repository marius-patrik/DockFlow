import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
type Space = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';
type AuthoredProfile =
  | Space
  | 'dockflow-custom-rgb'
  | 'dockflow-cmyk-coated'
  | 'dockflow-cmyk-uncoated'
  | 'dockflow-cmyk-newsprint'
  | 'dockflow-cmyk-custom'
  | 'dockflow-gray-gamma'
  | 'dockflow-gray-dotgain';
const hexToRgb = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
};
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 29 panel section: colour management & ICC verification
 * (§44) — binary ICC profiles, assign/convert policy, proof presets,
 * export with embedded profile, assign/convert, verify-all probes. All
 * processing is server-side via image.* (auto-MCP). */
export function ColourSection({ doc, onDone }: { doc: Doc; onDone?: (() => void) | undefined }) {
  const trpc = getImageHost().useTrpc();
  const client = getImageHost().useClient();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [space, setSpace] = useState<Space>('srgb');
  const [embedSpace, setEmbedSpace] = useState<AuthoredProfile>('srgb');
  const [lutType, setLutType] = useState<'mft2' | 'mAB'>('mft2');
  // Custom RGB authoring (primaries/white xy, gamma).
  const [primaries, setPrimaries] = useState('0.64,0.33 0.30,0.60 0.15,0.06');
  const [white, setWhite] = useState('0.3127,0.329');
  const [customGamma, setCustomGamma] = useState(2.2);
  // Custom ink setup (solid ink colours, separation, spot).
  const [inkCyan, setInkCyan] = useState('#00ffff');
  const [inkMagenta, setInkMagenta] = useState('#ff00ff');
  const [inkYellow, setInkYellow] = useState('#ffff00');
  const [inkBlack, setInkBlack] = useState('#000000');
  const [separation, setSeparation] = useState<'gcr' | 'ucr'>('gcr');
  const [ucr, setUcr] = useState(80);
  const [blackGeneration, setBlackGeneration] = useState(50);
  const [uca, setUca] = useState(0);
  const [spotInk, setSpotInk] = useState('#000000');
  const [spotDotGain, setSpotDotGain] = useState(14);
  const [format, setFormat] = useState<'jpeg' | 'png' | 'psd' | 'tiff' | 'webp' | 'avif' | 'jxl'>(
    'jpeg',
  );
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
  const policyQuery = useQuery(trpc.image.colourPolicy.queryOptions());
  const savePolicy = useMutation(
    trpc.image.saveColourPolicy.mutationOptions({
      onSuccess: (saved) => {
        policyQuery.refetch();
        setNote(`Colour policy saved: RGB ${saved.rgb} · CMYK ${saved.cmyk} · Gray ${saved.gray}`);
      },
      onError: (e) => setNote(e.message),
    }),
  );
  const policy = policyQuery.data;
  const patchPolicy = (patch: Record<string, unknown>) => {
    if (policy) savePolicy.mutate({ policy: { ...policy, ...patch } });
  };
  const profileFile = async (file: File, mode: 'embed' | 'strip') => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const dataBase64 = btoa(binary);
    const result =
      mode === 'embed'
        ? await client.image.embedProfileInFile.mutate({
            dataBase64,
            space: embedSpace,
            options: {
              lutType,
              ...(embedSpace === 'dockflow-custom-rgb'
                ? {
                    primaries: primaries
                      .trim()
                      .split(/\s+/)
                      .map((pair) => pair.split(',').map(Number)) as [
                      [number, number],
                      [number, number],
                      [number, number],
                    ],
                    white: white.split(',').map(Number) as [number, number],
                    gamma: customGamma,
                  }
                : {}),
              ...(embedSpace.startsWith('dockflow-cmyk')
                ? {
                    inkColours: {
                      cyan: hexToRgb(inkCyan),
                      magenta: hexToRgb(inkMagenta),
                      yellow: hexToRgb(inkYellow),
                      black: hexToRgb(inkBlack),
                    },
                    separation,
                    ucr: ucr / 100,
                    blackGeneration: blackGeneration / 100,
                    uca: uca / 100,
                    spotInkColour: hexToRgb(spotInk),
                    spotDotGain: spotDotGain / 100,
                  }
                : {}),
            },
          })
        : await client.image.stripProfileFromFile.mutate({ dataBase64 });
    const out = Uint8Array.from(atob(result.dataBase64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([out], { type: 'application/octet-stream' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
    setNote(
      mode === 'embed'
        ? `Embedded ${result.profileName ?? embedSpace} ICC in ${file.name} (${result.format.toUpperCase()}, ${result.bytes} bytes)`
        : `Stripped ICC profile from ${file.name} (${result.format.toUpperCase()}, ${result.bytes} bytes)`,
    );
  };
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
      jxl: 'image/jxl',
    };
    const url = URL.createObjectURL(
      new Blob([bytes], { type: mime[format] ?? 'application/octet-stream' }),
    );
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
            {catalogue.data.summary.partial} partial) — binary ICC profiles (RGB matrix, CMYK/gray
            LUT), JPEG/PNG/PSD/TIFF/WebP/AVIF/HEIC/JXL embedding, per-mode colour policies, assign
            vs convert, proof presets, gamut warning.
          </div>
        )}
        <div className={rowCls}>
          <Input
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
            <ChoiceSelect
              aria-label="ICC working space"
              className={inputCls}
              value={space}
              onValueChange={(e) => setSpace(e as Space)}
            >
              <option value="srgb">sRGB</option>
              <option value="adobe-rgb">Adobe RGB (1998)</option>
              <option value="prophoto">ProPhoto RGB</option>
              <option value="display-p3">Display P3</option>
            </ChoiceSelect>
          </label>
          <ChoiceSelect
            aria-label="ICC export format"
            className={inputCls}
            value={format}
            onValueChange={(e) => setFormat(e as typeof format)}
          >
            <option value="jpeg">JPEG</option>
            <option value="png">PNG</option>
            <option value="psd">PSD</option>
            <option value="tiff">TIFF</option>
            <option value="webp">WebP</option>
            <option value="avif">AVIF</option>
            <option value="jxl">JPEG XL</option>
          </ChoiceSelect>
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
          <ChoiceSelect
            aria-label="Rendering intent"
            className={inputCls}
            value={intent}
            onValueChange={(e) => setIntent(e as typeof intent)}
          >
            <option value="relative">Relative</option>
            <option value="perceptual">Perceptual</option>
            <option value="saturation">Saturation</option>
            <option value="absolute">Absolute</option>
          </ChoiceSelect>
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
        {policy && (
          <div className={rowCls}>
            <span className="opacity-70">Colour policies</span>
            {(
              [
                ['rgb', 'RGB'],
                ['cmyk', 'CMYK'],
                ['gray', 'Gray'],
              ] as const
            ).map(([mode, label]) => (
              <label key={mode} className="flex items-center gap-1">
                {label}
                <ChoiceSelect
                  aria-label={`${label} colour policy`}
                  className={inputCls}
                  value={policy[mode]}
                  onValueChange={(e) => patchPolicy({ [mode]: e })}
                >
                  <option value="use-embedded">Preserve embedded</option>
                  <option value="convert">Convert to working</option>
                  <option value="discard">Off</option>
                  <option value="ask">Ask</option>
                </ChoiceSelect>
              </label>
            ))}
            <label className="flex items-center gap-1">
              <Checkbox
                checked={policy.askOnMismatch}
                onCheckedChange={(e) => patchPolicy({ askOnMismatch: e })}
              />
              Ask on mismatch
            </label>
            <label className="flex items-center gap-1">
              <Checkbox
                checked={policy.askOnMissing}
                onCheckedChange={(e) => patchPolicy({ askOnMissing: e })}
              />
              Ask on missing profile
            </label>
          </div>
        )}
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            Embed profile
            <ChoiceSelect
              aria-label="ICC profile to embed in file"
              className={inputCls}
              value={embedSpace}
              onValueChange={(e) => setEmbedSpace(e as AuthoredProfile)}
            >
              <option value="srgb">sRGB</option>
              <option value="adobe-rgb">Adobe RGB (1998)</option>
              <option value="prophoto">ProPhoto RGB</option>
              <option value="display-p3">Display P3</option>
              <option value="dockflow-custom-rgb">Dockflow Custom RGB</option>
              <option value="dockflow-cmyk-coated">Dockflow CMYK Coated</option>
              <option value="dockflow-cmyk-uncoated">Dockflow CMYK Uncoated</option>
              <option value="dockflow-cmyk-newsprint">Dockflow CMYK Newsprint</option>
              <option value="dockflow-cmyk-custom">Dockflow CMYK Custom Ink</option>
              <option value="dockflow-gray-gamma">Dockflow Gray Gamma 2.2</option>
              <option value="dockflow-gray-dotgain">Dockflow Gray Dot Gain 20%</option>
            </ChoiceSelect>
          </label>
          <label className="flex items-center gap-1">
            LUT encoding
            <ChoiceSelect
              aria-label="ICC LUT encoding"
              className={inputCls}
              value={lutType}
              onValueChange={(e) => setLutType(e as typeof lutType)}
            >
              <option value="mft2">mft2 (ICC v2)</option>
              <option value="mAB">mAB (ICC v4)</option>
            </ChoiceSelect>
          </label>
          <label className="flex items-center gap-1">
            Embed in file
            <input
              aria-label="Embed profile in file"
              type="file"
              className="text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void profileFile(file, 'embed').catch((error: Error) => setNote(error.message));
              }}
            />
          </label>
          <label className="flex items-center gap-1">
            Strip profile from file
            <input
              aria-label="Strip profile from file"
              type="file"
              className="text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void profileFile(file, 'strip').catch((error: Error) => setNote(error.message));
              }}
            />
          </label>
        </div>
        {embedSpace === 'dockflow-custom-rgb' && (
          <div className={rowCls}>
            <label className="flex items-center gap-1">
              Primaries xy (R G B)
              <Input
                aria-label="Custom RGB primaries"
                className={inputCls}
                value={primaries}
                onChange={(e) => setPrimaries(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-1">
              White xy
              <Input
                aria-label="Custom RGB white point"
                className={inputCls}
                value={white}
                onChange={(e) => setWhite(e.target.value)}
              />
            </label>
            <span className="flex items-center gap-1">
              Gamma
              <NumericInput
                aria-label="Custom RGB gamma"
                className={inputCls}
                step={0.1}
                min={0.5}
                max={3.5}
                value={customGamma}
                onChange={setCustomGamma}
              />
            </span>
          </div>
        )}
        {embedSpace.startsWith('dockflow-cmyk') && (
          <div className={rowCls}>
            <span className="opacity-70">Ink colours</span>
            {(
              [
                ['Cyan ink', inkCyan, setInkCyan],
                ['Magenta ink', inkMagenta, setInkMagenta],
                ['Yellow ink', inkYellow, setInkYellow],
                ['Black ink', inkBlack, setInkBlack],
                ['Spot ink (K plate)', spotInk, setSpotInk],
              ] as const
            ).map(([label, value, set]) => (
              <span key={label} className="flex items-center gap-1">
                {label}
                <ColorPicker compact label={label} value={value} onChange={set} />
              </span>
            ))}
            <label className="flex items-center gap-1">
              Separation
              <ChoiceSelect
                aria-label="CMYK separation type"
                className={inputCls}
                value={separation}
                onValueChange={(e) => setSeparation(e as typeof separation)}
              >
                <option value="gcr">GCR</option>
                <option value="ucr">UCR</option>
              </ChoiceSelect>
            </label>
            {(
              [
                ['UCR %', ucr, setUcr],
                ['Black generation %', blackGeneration, setBlackGeneration],
                ['UCA %', uca, setUca],
                ['Spot dot gain %', spotDotGain, setSpotDotGain],
              ] as const
            ).map(([label, value, set]) => (
              <span key={label} className="flex items-center gap-1">
                {label}
                <NumericInput
                  aria-label={label}
                  className={inputCls}
                  min={0}
                  max={100}
                  value={value}
                  onChange={(next) => set(next)}
                />
              </span>
            ))}
          </div>
        )}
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
