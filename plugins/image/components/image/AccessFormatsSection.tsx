import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  colourPolicyMode,
  resolveMismatch,
  workingSpace as workingSpaceInfo,
} from '../../functions/image-colour';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

function download(name: string, content: Uint8Array | string, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
const b64Bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const toB64 = async (file: File) => {
  const buf = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < buf.length; i += 0x8000) {
    binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  }
  return btoa(binary);
};

const EXPORT_FORMATS = [
  'png',
  'jpeg',
  'webp',
  'tiff',
  'gif',
  'avif',
  'psd',
  'psb',
  'bmp',
  'tga',
  'ppm',
  'pgm',
  'pbm',
  'pam',
  'ico',
  'wbmp',
  'exr',
  'hdr',
  'cineon',
  'dpx',
  'pcx',
  'sgi',
  'iff',
  'jp2',
  'jxl',
] as const;
const LEGACY_FORMATS: readonly string[] = ['cineon', 'dpx', 'pcx', 'sgi', 'iff'];
const ICC_FORMATS: readonly string[] = ['png', 'jpeg', 'webp', 'tiff', 'avif', 'psd', 'psb', 'jxl'];
type ProfileAction = 'use-embedded' | 'convert' | 'assign' | 'discard';
const PROFILE_ACTIONS_KEY = 'dockflow:image-profile-actions';
function rememberedProfileAction(name: string): ProfileAction | null {
  try {
    const map = JSON.parse(readScopedMirror(PROFILE_ACTIONS_KEY) ?? '{}') as Record<
      string,
      ProfileAction
    >;
    return map[name] ?? null;
  } catch {
    // Corrupt remembered-choice storage falls back to asking again.
    return null;
  }
}
function rememberProfileAction(name: string, action: ProfileAction) {
  try {
    const map = JSON.parse(readScopedMirror(PROFILE_ACTIONS_KEY) ?? '{}') as Record<
      string,
      ProfileAction
    >;
    map[name] = action;
    writeScopedMirror(PROFILE_ACTIONS_KEY, JSON.stringify(map));
  } catch {
    // Remembering is best-effort; the import itself still proceeds.
  }
}

/** Slice 14 panel section: accessibility, i18n & formats (§25/§26) —
 * accessibility preferences (high contrast, UI/panel scale, cursor,
 * reduced motion, focus ring, announcements, colour-blind proof, locale,
 * RTL), screen-reader document/layer descriptions + alt-text editing,
 * keyboard catalogue, contrast checker, format catalogue with honest
 * read/write status, export/import for BMP/TGA/PNM/ICO/WBMP + PSD/sharp
 * formats, PSD fidelity report, ACO/ASE swatches and .cube LUTs.
 * Everything server-side via image.* (auto-MCP). */
export function AccessFormatsSection({
  doc,
  activeLayer,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  onDone: () => void;
}) {
  const trpc = getImageHost().useTrpc();
  const prefs = useQuery(trpc.image.accessibilityPrefs.queryOptions());
  const catalogue = useQuery(trpc.image.formatCatalogue.queryOptions());
  const fidelity = useQuery(trpc.image.fidelityReport.queryOptions({ id: doc.id }));
  const [locale, setLocale] = useState<'en' | 'cs' | 'sk'>('en');
  const description = useQuery(trpc.image.describeDocument.queryOptions({ id: doc.id, locale }));
  const keyboard = useQuery(trpc.image.keyboardCommands.queryOptions({ locale }));
  const [log, setLog] = useState<string[]>([]);
  const [docAlt, setDocAlt] = useState('');
  const [layerAlt, setLayerAlt] = useState('');
  const [fg, setFg] = useState('#ffffff');
  const [bg, setBg] = useState('#181818');
  const [contrast, setContrast] = useState('');
  const [exportFormat, setExportFormat] = useState<(typeof EXPORT_FORMATS)[number]>('bmp');
  const [exrPixelType, setExrPixelType] = useState<'half' | 'float'>(
    doc.bitDepth === 32 ? 'float' : 'half',
  );
  const [exrCompression, setExrCompression] = useState<'none' | 'rle' | 'zips' | 'zip'>('zip');
  const [exrAlpha, setExrAlpha] = useState(true);
  const [hdrRle, setHdrRle] = useState(true);
  const [legacyBitDepth, setLegacyBitDepth] = useState<8 | 10 | 12 | 16 | 32>(10);
  const [legacyAlpha, setLegacyAlpha] = useState(true);
  const [legacyCompression, setLegacyCompression] = useState(true);
  const [cineonMode, setCineonMode] = useState<'density' | 'rec709'>('density');
  const [dpxTransfer, setDpxTransfer] = useState<'density' | 'srgb' | 'bt709' | 'linear'>(
    'density',
  );
  const [jp2Lossless, setJp2Lossless] = useState(true);
  const [jp2Ratio, setJp2Ratio] = useState(10);
  const [jp2Container, setJp2Container] = useState<'jp2' | 'jpx' | 'j2k'>('jp2');
  const [jp2ColourSpace, setJp2ColourSpace] = useState<
    'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3' | 'sycc' | 'cmyk'
  >('srgb');
  const [jp2EmbedProfile, setJp2EmbedProfile] = useState(false);
  const [jp2ResolutionDpi, setJp2ResolutionDpi] = useState(300);
  const [formatFilter, setFormatFilter] = useState('');
  const [iccEmbed, setIccEmbed] = useState(true);
  const [jxlLossless, setJxlLossless] = useState(true);
  const [jxlAlpha, setJxlAlpha] = useState(true);
  const colourPolicy = useQuery(trpc.image.colourPolicy.queryOptions());
  const saveColourPolicy = useMutation(trpc.image.saveColourPolicy.mutationOptions());
  const [iccSpace, setIccSpace] = useState<
    'document' | 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3'
  >('document');
  const [pendingImport, setPendingImport] = useState<{
    name: string;
    dataBase64: string;
    profileName: string | null;
    recognised: boolean;
  } | null>(null);
  const [rememberProfile, setRememberProfile] = useState(false);
  const [lutGrade, setLutGrade] = useState<'identity' | 'warm' | 'cool' | 'mono' | 'contrast'>(
    'warm',
  );

  useEffect(() => {
    if (prefs.data) setLocale(prefs.data.locale);
  }, [prefs.data]);
  useEffect(() => {
    setDocAlt(description.data?.altText ?? '');
    const layer = description.data?.layers.find((l) => l.id === activeLayer);
    setLayerAlt(layer?.altText ?? '');
  }, [description.data, activeLayer]);

  const say = (message: string) => setLog((l) => [message, ...l].slice(0, 6));
  const refresh = {
    onSuccess: () => {
      prefs.refetch();
      description.refetch();
      fidelity.refetch();
      onDone();
    },
    onError: (e: { message: string }) => say(e.message),
  };
  const savePrefs = useMutation(trpc.image.saveAccessibilityPrefs.mutationOptions(refresh));
  const setAltText = useMutation(trpc.image.setAltText.mutationOptions(refresh));
  const importFormat = useMutation(trpc.image.importFormat.mutationOptions(refresh));
  const applyLut = useMutation(trpc.image.applyCubeLut.mutationOptions(refresh));
  const client = getImageHost().useClient();

  const p = prefs.data;
  const patchPrefs = (patch: Record<string, unknown>) => {
    if (p) savePrefs.mutate({ prefs: { ...p, ...patch } });
  };

  return (
    <details>
      <summary className="cursor-pointer font-medium">Accessibility &amp; formats</summary>
      <div className="mt-1 flex flex-col gap-2">
        <div aria-live="polite" className="sr-only">
          {description.data?.description ?? ''}
        </div>
        {p && (
          <>
            <div className={rowCls}>
              <span className={labelCls}>Locale</span>
              {(['en', 'cs', 'sk'] as const).map((l) => (
                <Button
                  key={l}
                  size="sm"
                  variant={locale === l ? 'default' : 'outline'}
                  onClick={() => {
                    setLocale(l);
                    patchPrefs({ locale: l });
                  }}
                >
                  {l.toUpperCase()}
                </Button>
              ))}
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={p.highContrast}
                  onChange={(e) => patchPrefs({ highContrast: e.target.checked })}
                />
                High contrast
              </label>
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={p.rtlMirroring}
                  onChange={(e) => patchPrefs({ rtlMirroring: e.target.checked })}
                />
                RTL mirroring
              </label>
            </div>
            <div className={rowCls}>
              <span className={labelCls}>UI scale {Math.round(p.uiFontScale * 100)}%</span>
              <input
                type="range"
                min={80}
                max={200}
                value={Math.round(p.uiFontScale * 100)}
                aria-label="UI font scale"
                onChange={(e) => patchPrefs({ uiFontScale: Number(e.target.value) / 100 })}
              />
              <span className={labelCls}>Panel text {Math.round(p.panelTextScale * 100)}%</span>
              <input
                type="range"
                min={80}
                max={200}
                value={Math.round(p.panelTextScale * 100)}
                aria-label="Panel text scale"
                onChange={(e) => patchPrefs({ panelTextScale: Number(e.target.value) / 100 })}
              />
              <span className={labelCls}>Focus ring</span>
              <input
                type="range"
                min={1}
                max={4}
                value={p.focusRingWidth}
                aria-label="Focus ring width"
                onChange={(e) => patchPrefs({ focusRingWidth: Number(e.target.value) })}
              />
            </div>
            <div className={rowCls}>
              <span className={labelCls}>Cursor</span>
              <select
                className={inputCls}
                value={p.cursorSize}
                aria-label="Cursor size"
                onChange={(e) => patchPrefs({ cursorSize: e.target.value })}
              >
                <option value="normal">Normal</option>
                <option value="large">Large</option>
                <option value="extra-large">Extra large</option>
              </select>
              <span className={labelCls}>Reduced motion</span>
              <select
                className={inputCls}
                value={p.reducedMotion}
                aria-label="Reduced motion"
                onChange={(e) => patchPrefs({ reducedMotion: e.target.value })}
              >
                <option value="system">System</option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </select>
              <span className={labelCls}>Colour-blind proof</span>
              <select
                className={inputCls}
                value={p.colourBlindProof}
                aria-label="Colour-blind proof"
                onChange={(e) => patchPrefs({ colourBlindProof: e.target.value })}
              >
                {['none', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className={rowCls}>
              {(
                [
                  ['preciseCursor', 'Precise cursor'],
                  ['announceLayerChanges', 'Announce layers'],
                  ['announceToolChanges', 'Announce tools'],
                  ['keyboardOnlyHints', 'Keyboard hints'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className={rowCls}>
                  <input
                    type="checkbox"
                    checked={p[key]}
                    onChange={(e) => patchPrefs({ [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
          </>
        )}

        <div className="text-xs opacity-80">{description.data?.description}</div>
        <div className={rowCls}>
          <input
            className={inputCls}
            value={docAlt}
            placeholder="Document alt text"
            aria-label="Document alt text"
            onChange={(e) => setDocAlt(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAltText.mutate({ id: doc.id, altText: docAlt || null })}
          >
            Save document alt
          </Button>
          <input
            className={inputCls}
            value={layerAlt}
            placeholder="Active layer alt text"
            aria-label="Layer alt text"
            onChange={(e) => setLayerAlt(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!activeLayer}
            onClick={() =>
              activeLayer &&
              setAltText.mutate({ id: doc.id, layerId: activeLayer, altText: layerAlt || null })
            }
          >
            Save layer alt
          </Button>
        </div>

        <div className={rowCls}>
          <span className={labelCls}>Contrast</span>
          <ColorPicker compact value={fg} label="Foreground colour" onChange={setFg} />
          <ColorPicker compact value={bg} label="Background colour" onChange={setBg} />
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const r = await client.image.contrastCheck.query({ foreground: fg, background: bg });
              if (r)
                setContrast(
                  `${r.ratio}:1 — AA ${r.aaNormal ? 'pass' : 'fail'}, AAA ${r.aaaNormal ? 'pass' : 'fail'}`,
                );
            }}
          >
            Check
          </Button>
          <span className="text-xs">{contrast}</span>
        </div>

        <details>
          <summary className="cursor-pointer text-xs">
            Keyboard operation ({keyboard.data?.commands.length ?? 0})
          </summary>
          <div className="mt-1 grid grid-cols-2 gap-x-2 text-caption opacity-80">
            {keyboard.data?.commands.map((c) => (
              <div key={c.id}>
                <kbd>{c.keys}</kbd> {c.label}
              </div>
            ))}
          </div>
        </details>

        <div className={rowCls}>
          <span className={labelCls}>Export</span>
          <select
            className={inputCls}
            value={exportFormat}
            aria-label="Export format"
            onChange={(e) => {
              const next = e.target.value as typeof exportFormat;
              setExportFormat(next);
              if (next === 'sgi') setLegacyBitDepth((doc.bitDepth ?? 8) >= 16 ? 16 : 8);
              if (next === 'cineon' || next === 'dpx') setLegacyBitDepth(10);
              if (next === 'jp2') setLegacyBitDepth((doc.bitDepth ?? 8) >= 16 ? 16 : 8);
            }}
          >
            {EXPORT_FORMATS.map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
          {exportFormat === 'exr' && (
            <>
              <select
                className={inputCls}
                value={exrPixelType}
                aria-label="EXR channel depth"
                onChange={(e) => setExrPixelType(e.target.value as typeof exrPixelType)}
              >
                <option value="half">Half (16-bit)</option>
                <option value="float">Float (32-bit)</option>
              </select>
              <select
                className={inputCls}
                value={exrCompression}
                aria-label="EXR compression"
                onChange={(e) => setExrCompression(e.target.value as typeof exrCompression)}
              >
                <option value="none">No compression</option>
                <option value="rle">RLE</option>
                <option value="zips">ZIP (1 line)</option>
                <option value="zip">ZIP (16 lines)</option>
              </select>
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={exrAlpha}
                  onChange={(e) => setExrAlpha(e.target.checked)}
                />
                Alpha channel
              </label>
            </>
          )}
          {LEGACY_FORMATS.includes(exportFormat) && (
            <>
              {(exportFormat === 'cineon' || exportFormat === 'dpx' || exportFormat === 'sgi') && (
                <select
                  className={inputCls}
                  value={legacyBitDepth}
                  aria-label="Legacy format bit depth"
                  onChange={(e) => {
                    const bits = Number(e.target.value) as typeof legacyBitDepth;
                    setLegacyBitDepth(bits);
                    if (bits === 32 && dpxTransfer === 'density') setDpxTransfer('linear');
                  }}
                >
                  {(exportFormat === 'sgi'
                    ? [8, 16]
                    : exportFormat === 'dpx'
                      ? [8, 10, 12, 16, 32]
                      : [8, 10, 12, 16]
                  ).map((bits) => (
                    <option key={bits} value={bits}>
                      {bits}-bit
                    </option>
                  ))}
                </select>
              )}
              {exportFormat === 'cineon' && (
                <select
                  className={inputCls}
                  value={cineonMode}
                  aria-label="Cineon channel form"
                  onChange={(e) => setCineonMode(e.target.value as typeof cineonMode)}
                >
                  <option value="density">Printing density</option>
                  <option value="rec709">Rec.709 RGB(A)</option>
                </select>
              )}
              {exportFormat === 'dpx' && (
                <select
                  className={inputCls}
                  value={dpxTransfer}
                  aria-label="DPX transfer"
                  onChange={(e) => setDpxTransfer(e.target.value as typeof dpxTransfer)}
                >
                  <option value="density">Printing density</option>
                  <option value="srgb">sRGB</option>
                  <option value="bt709">BT.709</option>
                  <option value="linear">Linear</option>
                </select>
              )}
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={legacyAlpha}
                  onChange={(e) => setLegacyAlpha(e.target.checked)}
                />
                Alpha channel
              </label>
              {(exportFormat === 'pcx' || exportFormat === 'sgi' || exportFormat === 'iff') && (
                <label className={rowCls}>
                  <input
                    type="checkbox"
                    checked={legacyCompression}
                    onChange={(e) => setLegacyCompression(e.target.checked)}
                  />
                  Compression
                </label>
              )}
            </>
          )}
          {exportFormat === 'jp2' && (
            <>
              <select
                className={inputCls}
                value={legacyBitDepth}
                aria-label="JPEG 2000 bit depth"
                onChange={(e) => setLegacyBitDepth(Number(e.target.value) as typeof legacyBitDepth)}
              >
                {[8, 16].map((bits) => (
                  <option key={bits} value={bits}>
                    {bits}-bit
                  </option>
                ))}
              </select>
              <select
                className={inputCls}
                value={jp2Container}
                aria-label="JPEG 2000 container"
                onChange={(e) => setJp2Container(e.target.value as typeof jp2Container)}
              >
                <option value="jp2">JP2 container</option>
                <option value="jpx">JPX container</option>
                <option value="j2k">J2K codestream</option>
              </select>
              <select
                className={inputCls}
                value={jp2ColourSpace}
                aria-label="JPEG 2000 colour space"
                onChange={(e) => {
                  const next = e.target.value as typeof jp2ColourSpace;
                  setJp2ColourSpace(next);
                  if (next !== 'srgb' && next !== 'sycc' && next !== 'cmyk')
                    setJp2EmbedProfile(true);
                  if (next === 'sycc' || next === 'cmyk') setJp2EmbedProfile(false);
                  if (next !== 'srgb' && jp2Container === 'j2k') setJp2Container('jp2');
                }}
              >
                <option value="srgb">sRGB</option>
                <option value="adobe-rgb">Adobe RGB (ICC)</option>
                <option value="prophoto">ProPhoto (ICC)</option>
                <option value="display-p3">Display P3 (ICC)</option>
                <option value="sycc">sYCC</option>
                <option value="cmyk">CMYK</option>
              </select>
              {jp2ColourSpace !== 'sycc' && jp2ColourSpace !== 'cmyk' && (
                <label className={rowCls}>
                  <input
                    type="checkbox"
                    checked={jp2EmbedProfile}
                    onChange={(e) => setJp2EmbedProfile(e.target.checked)}
                  />
                  Embed ICC profile
                </label>
              )}
              {jp2Container !== 'j2k' && (
                <span className={rowCls}>
                  <span className={labelCls}>Resolution dpi</span>
                  <NumericInput
                    className={inputCls}
                    min={1}
                    max={100000}
                    value={jp2ResolutionDpi}
                    aria-label="JPEG 2000 capture resolution dpi"
                    onChange={setJp2ResolutionDpi}
                  />
                </span>
              )}
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={legacyAlpha}
                  onChange={(e) => setLegacyAlpha(e.target.checked)}
                />
                Alpha channel
              </label>
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={jp2Lossless}
                  onChange={(e) => setJp2Lossless(e.target.checked)}
                />
                Lossless
              </label>
              {!jp2Lossless && (
                <select
                  className={inputCls}
                  value={jp2Ratio}
                  aria-label="JPEG 2000 compression ratio"
                  onChange={(e) => setJp2Ratio(Number(e.target.value))}
                >
                  {[2, 5, 10, 20, 50, 100].map((ratio) => (
                    <option key={ratio} value={ratio}>
                      {ratio}:1
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
          {exportFormat === 'hdr' && (
            <label className={rowCls}>
              <input
                type="checkbox"
                checked={hdrRle}
                onChange={(e) => setHdrRle(e.target.checked)}
              />
              RLE scanlines
            </label>
          )}
          {exportFormat === 'jxl' && (
            <>
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={jxlLossless}
                  onChange={(e) => setJxlLossless(e.target.checked)}
                />
                Lossless
              </label>
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={jxlAlpha}
                  onChange={(e) => setJxlAlpha(e.target.checked)}
                />
                Alpha
              </label>
            </>
          )}
          {ICC_FORMATS.includes(exportFormat) && (
            <>
              <label className={rowCls}>
                <input
                  type="checkbox"
                  checked={iccEmbed}
                  onChange={(e) => setIccEmbed(e.target.checked)}
                />
                Embed ICC profile
              </label>
              {iccEmbed && (
                <select
                  className={inputCls}
                  value={iccSpace}
                  aria-label="ICC export colour space"
                  onChange={(e) => setIccSpace(e.target.value as typeof iccSpace)}
                >
                  <option value="document">Document space</option>
                  <option value="srgb">sRGB</option>
                  <option value="adobe-rgb">Adobe RGB (1998)</option>
                  <option value="prophoto">ProPhoto RGB</option>
                  <option value="display-p3">Display P3</option>
                </select>
              )}
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const r = await client.image.exportFormat.query({
                id: doc.id,
                format: exportFormat,
                exrPixelType,
                exrCompression,
                exrAlpha,
                hdrRle,
                legacyBitDepth,
                legacyAlpha,
                legacyCompression,
                cineonMode,
                dpxTransfer,
                jp2BitDepth: legacyBitDepth === 16 ? 16 : 8,
                jp2Alpha: jp2ColourSpace === 'cmyk' ? false : legacyAlpha,
                jp2Lossless,
                jp2CompressionRatio: jp2Ratio,
                jp2Container,
                jp2ColourSpace,
                jp2EmbedProfile:
                  jp2ColourSpace === 'sycc' || jp2ColourSpace === 'cmyk' ? false : jp2EmbedProfile,
                jp2ResolutionDpi: jp2Container === 'j2k' ? undefined : jp2ResolutionDpi,
                iccEmbed: ICC_FORMATS.includes(exportFormat) ? iccEmbed : undefined,
                iccSpace: ICC_FORMATS.includes(exportFormat) ? iccSpace : undefined,
                jxlLossless: exportFormat === 'jxl' ? jxlLossless : undefined,
                jxlAlpha: exportFormat === 'jxl' ? jxlAlpha : undefined,
              });
              if (r) {
                download(r.name, b64Bytes(r.dataBase64), r.mimeType);
                say(
                  `Exported ${r.name} (${r.bytes} B)${r.icc.embedded ? ` with ${r.icc.space} ICC` : ''}`,
                );
              }
            }}
          >
            Download
          </Button>
          <label className={rowCls}>
            <span className={labelCls}>Import file</span>
            <input
              type="file"
              className="text-xs"
              aria-label="Import image file"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const dataBase64 = await toB64(file);
                const workingSpace = doc.profile ?? 'srgb';
                const parsed = await client.image.parseProfile
                  .query({ base64: dataBase64 })
                  .catch((error: unknown) => {
                    reportCaughtError('image import profile parse', error);
                    return null;
                  });
                const profileName = parsed?.profile?.name ?? null;
                const runImport = (profileAction?: ProfileAction) =>
                  importFormat.mutate(
                    { name: file.name, dataBase64, profileAction, workingSpace },
                    {
                      onSuccess: (r) =>
                        say(
                          `Imported ${file.name} as ${r.format ?? 'image'}${r.profile ? ` — ${r.profile.note}` : ''}`,
                        ),
                    },
                  );
                const policy = colourPolicy.data;
                if (!profileName) {
                  if (policy?.askOnMissing) {
                    setPendingImport({
                      name: file.name,
                      dataBase64,
                      profileName: null,
                      recognised: false,
                    });
                  } else runImport();
                  return;
                }
                if (parsed?.recognisedSpaceId === workingSpace) {
                  runImport();
                  return;
                }
                const remembered =
                  rememberedProfileAction(profileName) ??
                  (policy?.exceptions[profileName] as ProfileAction | undefined);
                if (remembered && remembered !== ('ask' as ProfileAction)) {
                  runImport(remembered);
                  return;
                }
                const resolved = policy
                  ? resolveMismatch(
                      policy,
                      colourPolicyMode(parsed?.profile?.colourSpace),
                      profileName,
                      workingSpaceInfo(workingSpace).name,
                    )
                  : null;
                if (resolved && !resolved.needsDialog) {
                  runImport(
                    resolved.action === 'ask' ? 'use-embedded' : (resolved.action as ProfileAction),
                  );
                  return;
                }
                setPendingImport({
                  name: file.name,
                  dataBase64,
                  profileName,
                  recognised: parsed?.recognisedSpaceId !== null,
                });
              }}
            />
          </label>
        </div>

        {pendingImport && (
          <div className={rowCls} role="dialog" aria-label="Embedded profile mismatch">
            <span>
              {pendingImport.profileName
                ? `${pendingImport.name} embeds ${pendingImport.profileName}; working space is ${doc.profile ?? 'srgb'}.`
                : `${pendingImport.name} has no embedded profile; working space is ${doc.profile ?? 'srgb'}.`}
            </span>
            {(
              [
                ['use-embedded', 'Use embedded'],
                ['convert', 'Convert to working'],
                ['assign', 'Assign working'],
                ['discard', 'Discard profile'],
              ] as [ProfileAction, string][]
            ).map(([action, label]) => (
              <Button
                key={action}
                size="sm"
                variant="outline"
                disabled={
                  (action === 'convert' && !pendingImport.recognised) ||
                  (!pendingImport.profileName &&
                    (action === 'convert' || action === 'use-embedded'))
                }
                title={
                  action === 'convert' && !pendingImport.recognised
                    ? 'Conversion needs a recognised matrix profile'
                    : undefined
                }
                onClick={() => {
                  if (rememberProfile && pendingImport.profileName) {
                    rememberProfileAction(pendingImport.profileName, action);
                    if (colourPolicy.data)
                      saveColourPolicy.mutate({
                        policy: {
                          ...colourPolicy.data,
                          exceptions: {
                            ...colourPolicy.data.exceptions,
                            [pendingImport.profileName]: action,
                          },
                        },
                      });
                  }
                  const pending = pendingImport;
                  setPendingImport(null);
                  importFormat.mutate(
                    {
                      name: pending.name,
                      dataBase64: pending.dataBase64,
                      profileAction: action,
                      workingSpace: doc.profile ?? 'srgb',
                    },
                    {
                      onSuccess: (r) =>
                        say(
                          `Imported ${pending.name} as ${r.format ?? 'image'}${r.profile ? ` — ${r.profile.note}` : ''}`,
                        ),
                    },
                  );
                }}
              >
                {label}
              </Button>
            ))}
            <label className={rowCls}>
              <input
                type="checkbox"
                checked={rememberProfile}
                onChange={(e) => setRememberProfile(e.target.checked)}
              />
              Remember for this profile
            </label>
            <Button size="sm" variant="outline" onClick={() => setPendingImport(null)}>
              Cancel
            </Button>
          </div>
        )}

        {fidelity.data && (
          <div className="text-caption opacity-80">
            PSD fidelity: {fidelity.data.format.toUpperCase()}
            {fidelity.data.features
              .filter((f) => f.present)
              .map((f) => ` · ${f.feature} ${f.preserved}`)
              .join('')}
            {fidelity.data.warnings.map((w) => (
              <div key={w}>⚠ {w}</div>
            ))}
          </div>
        )}

        <div className={rowCls}>
          <span className={labelCls}>Swatches</span>
          {(['aco', 'ase'] as const).map((format) => (
            <Button
              key={format}
              size="sm"
              variant="outline"
              onClick={async () => {
                const r = await client.image.exportSwatches.query({
                  format,
                  swatches: [
                    { name: 'Foreground', r: 0, g: 0, b: 0 },
                    { name: 'Background', r: 255, g: 255, b: 255 },
                  ],
                });
                if (r) download(r.name, b64Bytes(r.dataBase64), 'application/octet-stream');
              }}
            >
              Export .{format}
            </Button>
          ))}
          <span className={labelCls}>LUT</span>
          <select
            className={inputCls}
            value={lutGrade}
            aria-label="LUT grade"
            onChange={(e) => setLutGrade(e.target.value as typeof lutGrade)}
          >
            {(['identity', 'warm', 'cool', 'mono', 'contrast'] as const).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const r = await client.image.exportCubeLut.query({ grade: lutGrade });
              if (r) download(r.name, r.text, 'text/plain');
            }}
          >
            Export .cube
          </Button>
          <label className={rowCls}>
            <span className={labelCls}>Apply .cube</span>
            <input
              type="file"
              accept=".cube"
              className="text-xs"
              aria-label="Apply cube LUT"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) applyLut.mutate({ id: doc.id, text: await file.text() });
              }}
            />
          </label>
        </div>

        <details>
          <summary className="cursor-pointer text-xs">
            Format catalogue ({catalogue.data?.formats.length ?? 0})
          </summary>
          <input
            className={inputCls}
            value={formatFilter}
            placeholder="Filter formats"
            aria-label="Filter formats"
            onChange={(e) => setFormatFilter(e.target.value)}
          />
          <div className="mt-1 flex flex-col gap-0.5 text-caption opacity-80">
            {catalogue.data?.formats
              .filter(
                (f) =>
                  f.name.toLowerCase().includes(formatFilter.toLowerCase()) ||
                  f.id.includes(formatFilter.toLowerCase()),
              )
              .map((f) => (
                <div key={f.id}>
                  <strong>{f.name}</strong> .{f.extensions.join('/.')} — read {f.read}, write{' '}
                  {f.write}. {f.notes}
                </div>
              ))}
          </div>
        </details>

        {log.map((line) => (
          <div key={line} className="text-caption opacity-70">
            {line}
          </div>
        ))}
      </div>
    </details>
  );
}
