/**
 * Image slice 23 (§38): import workflows — pure catalogue + planners.
 * Server decode/rasterise/transform lives in packages/server/src/image-import.ts;
 * everything here is deterministic data/math shared by panel, server
 * verification and MCP catalogue.
 */
import {
  detectFormat,
  FORMAT_REGISTRY,
  formatByExtension,
} from '@dockflow/lib/image/image-access-formats';

export type ImportStatus = 'available' | 'status';

export interface ImportSource {
  id: string;
  label: string;
  detail: string;
  status: ImportStatus;
  procedure?: string | undefined;
}

export const IMPORT_SOURCES: ImportSource[] = [
  {
    id: 'os-drag-drop',
    label: 'Drag-drop from Finder/Explorer',
    detail:
      'Drop files on the canvas to place them as smart objects, or on the Import section; unknown/status formats are refused plainly per file.',
    status: 'available',
    procedure: 'image.placeImage',
  },
  {
    id: 'explorer-panel',
    label: 'Drag from file explorer panel',
    detail:
      'Explorer drags deliver a path payload into the same place pipeline; reading arbitrary host paths stays host-gated outside this slice.',
    status: 'status',
    procedure: 'image.placeImage',
  },
  {
    id: 'browser-panel',
    label: 'Drag from browser panel',
    detail:
      'Browser image drags deliver a URL payload, fetched server-side through the SSRF guard and placed.',
    status: 'available',
    procedure: 'image.importImageFromUrl',
  },
  {
    id: 'clipboard',
    label: 'Paste from clipboard',
    detail:
      'Clipboard PNG/JPEG pastes as a new layer with a profile-assumption policy (ask / assume working / convert / discard).',
    status: 'available',
    procedure: 'image.pasteClipboardImage',
  },
  {
    id: 'url',
    label: 'Import from URL',
    detail:
      'SSRF-guarded server fetch with a size cap; URLs with embedded credentials are refused.',
    status: 'available',
    procedure: 'image.importImageFromUrl',
  },
  {
    id: 'place-embedded',
    label: 'Place Embedded',
    detail:
      'Places a file as a smart object: untransformed source kept, transform-on-place (fit/scale/rotate/anchor), Replace Contents later.',
    status: 'available',
    procedure: 'image.placeImage',
  },
  {
    id: 'place-linked',
    label: 'Place Linked',
    detail:
      'Like embedded, plus the source reference + content hash are recorded so staleness is detectable; refresh via Replace Contents.',
    status: 'available',
    procedure: 'image.placeImage',
  },
  {
    id: 'load-stack',
    label: 'Load files into stack / layers',
    detail:
      'Many files become one document sized to the largest source, one centred layer per file (smart object optional).',
    status: 'available',
    procedure: 'image.loadIntoStack',
  },
  {
    id: 'video-frames',
    label: 'Import video frames to layers',
    detail: 'ffmpeg extracts frames at an fps/count over a time range; each frame becomes a layer.',
    status: 'available',
    procedure: 'image.videoFramesToLayers',
  },
  {
    id: 'scanner-camera',
    label: 'Scanner / camera import (WIA/TWAIN)',
    detail:
      'No web equivalent: device import belongs to the Tauri shell / OS import folder. Drop or paste the scanned file instead — stated, not faked.',
    status: 'status',
  },
  {
    id: 'pdf-placement',
    label: 'PDF placement rasterisation',
    detail:
      'Page, dpi, anti-alias and crop box (media/crop/trim/bleed/art) options; rasterised server-side with poppler when present.',
    status: 'available',
    procedure: 'image.placeImage',
  },
  {
    id: 'eps-placement',
    label: 'EPS placement rasterisation',
    detail: 'Status: no Ghostscript on the server, so EPS is refused plainly instead of faked.',
    status: 'status',
  },
  {
    id: 'svg-placement',
    label: 'SVG placement rasterisation',
    detail:
      'Rasterised at the requested dpi/scale with anti-aliasing; the vector source is kept in the smart object.',
    status: 'available',
    procedure: 'image.placeImage',
  },
  {
    id: 'illustrator-paste',
    label: 'Illustrator clipboard paste',
    detail:
      'Paste options: smart object (keeps vector source), pixels (rasterises), shape, or path — with what each preserves stated.',
    status: 'available',
    procedure: 'image.pasteClipboardImage',
  },
  {
    id: 'screenshot-paste',
    label: 'Screenshot paste with profile assumption',
    detail:
      'Untagged screenshot pixels assume the working profile; a mismatched embedded profile asks instead of silently converting.',
    status: 'available',
    procedure: 'image.pasteClipboardImage',
  },
];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchImportSources(query: string): ImportSource[] {
  const q = fold(query.trim());
  if (!q) return IMPORT_SOURCES;
  return IMPORT_SOURCES.filter((s) => fold(`${s.label} ${s.detail} ${s.id}`).includes(q));
}

export function importSummary() {
  return {
    sources: IMPORT_SOURCES.length,
    available: IMPORT_SOURCES.filter((s) => s.status === 'available').length,
    status: IMPORT_SOURCES.filter((s) => s.status === 'status').length,
  };
}

/* ---------------- drop classification ---------------- */

export interface DropDecision {
  name: string;
  format: string | null;
  action: 'place' | 'open' | 'status' | 'reject';
  message: string;
}

/** Per-file drop decision: onto a canvas places, elsewhere opens. */
export function classifyDrop(names: string[], target: 'canvas' | 'document'): DropDecision[] {
  return names.map((name) => {
    const ext = name.split('.').pop() ?? '';
    const format = formatByExtension(ext);
    if (!format)
      return {
        name,
        format: null,
        action: 'reject' as const,
        message: 'Unknown extension — not an image format Dockflow recognises.',
      };
    if (format.read === 'unsupported' || format.read === 'status-only')
      return {
        name,
        format: format.id,
        action: 'status' as const,
        message: `${format.name} is ${format.read}: ${format.notes}`,
      };
    return {
      name,
      format: format.id,
      action: target === 'canvas' ? ('place' as const) : ('open' as const),
      message:
        target === 'canvas'
          ? `Places as a smart object (${format.name}).`
          : `Opens as a new document (${format.name}).`,
    };
  });
}

/** Magic bytes win over the file name when both are known. */
export function classifyBytes(name: string, bytes: Uint8Array): DropDecision {
  const detected = detectFormat(bytes);
  const [byName] = classifyDrop([name], 'canvas');
  if (!detected) return byName!;
  const format = FORMAT_REGISTRY.find((entry) => entry.id === detected) ?? null;
  if (format && (format.read === 'unsupported' || format.read === 'status-only'))
    return {
      name,
      format: format.id,
      action: 'status',
      message: `${format.name} is ${format.read}: ${format.notes}`,
    };
  return {
    name,
    format: detected,
    action: 'place',
    message: `Places as a smart object (${format?.name ?? detected}).`,
  };
}

/* ---------------- place transform ---------------- */

export type PlaceAnchor =
  | 'top-left'
  | 'top'
  | 'top-right'
  | 'left'
  | 'centre'
  | 'right'
  | 'bottom-left'
  | 'bottom'
  | 'bottom-right';

export interface PlaceOptions {
  /** Explicit scale percent (100 = source pixels). */
  scalePercent?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  rotation?: number | undefined;
  anchor?: PlaceAnchor | undefined;
  x?: number | undefined;
  y?: number | undefined;
  /** Photoshop default: shrink to fit, never upscale. */
  fit?: boolean | undefined;
}

export interface PlacedRect {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  rotation: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function placeTransform(
  source: { width: number; height: number },
  canvas: { width: number; height: number },
  options: PlaceOptions = {},
): PlacedRect {
  if (!(source.width > 0) || !(source.height > 0)) throw new Error('Placed source has no size');
  if (!(canvas.width > 0) || !(canvas.height > 0)) throw new Error('Canvas has no size');
  let scale: number;
  if (options.width && options.width > 0) scale = options.width / source.width;
  else if (options.height && options.height > 0) scale = options.height / source.height;
  else if (options.scalePercent && options.scalePercent > 0)
    scale = clamp(options.scalePercent, 0.1, 6400) / 100;
  else if (options.fit === false) scale = 1;
  else scale = Math.min(1, canvas.width / source.width, canvas.height / source.height);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const anchor = options.anchor ?? 'centre';
  const ax = anchor.includes('left') ? 0 : anchor.includes('right') ? 1 : 0.5;
  const ay = anchor.startsWith('top') ? 0 : anchor.startsWith('bottom') ? 1 : 0.5;
  const x = Math.round((options.x ?? ax * canvas.width) - ax * width);
  const y = Math.round((options.y ?? ay * canvas.height) - ay * height);
  const rotation = (((options.rotation ?? 0) % 360) + 360) % 360;
  return { x, y, width, height, scale: width / source.width, rotation };
}

/* ---------------- rasterisation options ---------------- */

export type CropBox = 'media' | 'crop' | 'trim' | 'bleed' | 'art';

export interface RasteriseOptions {
  page?: number | undefined;
  dpi?: number | undefined;
  antiAlias?: boolean | undefined;
  cropBox?: CropBox | undefined;
  scale?: number | undefined;
}

export interface RasterisePlan {
  kind: 'pdf' | 'eps' | 'svg';
  status: ImportStatus;
  page: number;
  dpi: number;
  antiAlias: boolean;
  cropBox: CropBox;
  /** Output pixels when the intrinsic point size is known. */
  output?: { width: number; height: number } | undefined;
  note: string;
}

export function rasterisePlan(
  kind: 'pdf' | 'eps' | 'svg',
  options: RasteriseOptions = {},
  intrinsicPt?: { width: number; height: number },
): RasterisePlan {
  const dpi = clamp(Math.round(options.dpi ?? 300), 9, 2400);
  const page = clamp(Math.round(options.page ?? 1), 1, 10000);
  const antiAlias = options.antiAlias !== false;
  const cropBox = options.cropBox ?? 'crop';
  if (kind === 'eps')
    return {
      kind,
      status: 'status',
      page,
      dpi,
      antiAlias,
      cropBox,
      note: 'EPS rasterisation needs Ghostscript, which is not installed on the server; convert to PDF/SVG first.',
    };
  // PDF points are 1/72in; SVG user units are CSS px at 96dpi.
  const perUnit = kind === 'pdf' ? dpi / 72 : (options.scale ?? dpi / 96);
  const output = intrinsicPt
    ? {
        width: Math.max(1, Math.round(intrinsicPt.width * perUnit)),
        height: Math.max(1, Math.round(intrinsicPt.height * perUnit)),
      }
    : undefined;
  return {
    kind,
    status: 'available',
    page,
    dpi,
    antiAlias,
    cropBox,
    output,
    note:
      kind === 'pdf'
        ? `Page ${page} at ${dpi} dpi, ${cropBox} box, anti-alias ${antiAlias ? 'on' : 'off'} (poppler).`
        : `SVG rasterised at ${dpi} dpi equivalent, anti-alias ${antiAlias ? 'on' : 'off'}; vector source kept.`,
  };
}

/* ---------------- clipboard profile assumption ---------------- */

export type ProfilePolicy = 'ask' | 'assume-working' | 'convert' | 'discard';

export interface ProfileDecision {
  action: 'assume-working' | 'convert' | 'discard' | 'needs-dialog';
  assumedProfile: string;
  choices?: string[] | undefined;
  note: string;
}

export function clipboardProfileDecision(
  policy: ProfilePolicy,
  embeddedProfile: string | null,
  workingProfile = 'sRGB',
): ProfileDecision {
  if (!embeddedProfile)
    return {
      action: 'assume-working',
      assumedProfile: workingProfile,
      note: `Untagged clipboard pixels assume the working profile (${workingProfile}).`,
    };
  if (embeddedProfile === workingProfile)
    return {
      action: 'assume-working',
      assumedProfile: workingProfile,
      note: `Embedded profile already matches the working profile (${workingProfile}).`,
    };
  if (policy === 'convert')
    return {
      action: 'convert',
      assumedProfile: workingProfile,
      note: `Converting ${embeddedProfile} to the working profile (${workingProfile}).`,
    };
  if (policy === 'discard' || policy === 'assume-working')
    return {
      action: policy === 'discard' ? 'discard' : 'assume-working',
      assumedProfile: workingProfile,
      note: `Discarding embedded ${embeddedProfile}; pixels are treated as ${workingProfile} (colours may shift).`,
    };
  return {
    action: 'needs-dialog',
    assumedProfile: workingProfile,
    choices: ['convert', 'discard', 'cancel'],
    note: `Clipboard image is tagged ${embeddedProfile} but the document works in ${workingProfile}. Convert, discard, or cancel?`,
  };
}

/* ---------------- load into stack ---------------- */

export interface StackFile {
  name: string;
  width: number;
  height: number;
}

export interface StackPlan {
  canvas: { width: number; height: number };
  layers: { name: string; rect: PlacedRect; smart: boolean }[];
}

export function loadStackPlan(
  files: StackFile[],
  options: { sortByName?: boolean | undefined; smart?: boolean | undefined } = {},
): StackPlan {
  if (files.length === 0) throw new Error('No files to load into a stack');
  const ordered = options.sortByName
    ? [...files].sort((a, b) => a.name.localeCompare(b.name))
    : files;
  const canvas = {
    width: Math.max(...ordered.map((f) => f.width)),
    height: Math.max(...ordered.map((f) => f.height)),
  };
  return {
    canvas,
    layers: ordered.map((f) => ({
      name: f.name.replace(/\.[^.]+$/, '') || f.name,
      rect: placeTransform(f, canvas, { fit: false }),
      smart: options.smart !== false,
    })),
  };
}

/* ---------------- Illustrator paste + scanner status ---------------- */

export const ILLUSTRATOR_PASTE_OPTIONS = [
  {
    id: 'smart-object',
    label: 'Smart Object',
    preserves: 'Vector source kept; re-rasterises on transform, Replace Contents works.',
  },
  {
    id: 'pixels',
    label: 'Pixels',
    preserves: 'Rasterised at the chosen dpi; no vector source afterwards.',
  },
  {
    id: 'shape',
    label: 'Shape Layer',
    preserves: 'Path + fill as a shape layer where the payload is a single filled path.',
  },
  {
    id: 'path',
    label: 'Path',
    preserves: 'Work path only; no fill, stroke it or make a selection from it.',
  },
] as const;

export function scannerStatus() {
  return {
    status: 'status' as const,
    wia: 'Windows Image Acquisition has no web equivalent; use the Tauri shell or scan to a folder and drop the file in.',
    twain:
      'TWAIN likewise needs native device access (Tauri shell); not claimed from the web client.',
    camera:
      'Camera import via the OS import folder / Explorer drag-drop, or paste a screenshot from the clipboard.',
    alternatives: ['os-drag-drop', 'clipboard', 'url'],
  };
}
