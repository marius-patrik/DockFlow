/**
 * ICC embed/extract/honour for PSD/PSB, TIFF, WebP, AVIF and HEIC
 * (PLAN 27), joining JPEG APP2, PNG iCCP and JPEG 2000
 * restricted-ICC; JPEG XL embeds/extracts through ffmpeg/libjxl
 * (`image-jxl.ts`) because its profile lives in codestream
 * metadata. Export embeds the authored binary profile for the
 * document space (or a chosen space, converting pixels first);
 * open, place and load-into-stack extract the embedded profile and
 * apply the per-mode colour policy (preserve / convert / off /
 * ask, warning toggles, remembered exceptions) or an explicit
 * dialog choice. Container surgery is pure client lib; this module
 * is the server policy around it.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  type AuthoredProfileId,
  type AuthoredProfileOptions,
  authoredProfileName,
  buildAuthoredIccProfile,
  buildIccProfile,
  type ColourPolicy,
  colourPolicyMode,
  convertChannelsFromProfile,
  DEFAULT_COLOUR_POLICY,
  embedIccInContainer,
  embedPngIcc,
  extractIccFromContainer,
  extractPngIccCompressed,
  ICC_CONTAINER_FORMATS,
  normalizeColourPolicy,
  type ProfileOnOpenAction,
  parseIccProfile,
  planProfileOnOpen,
  type RecognisedIccProfile,
  recognisedIccProfile,
  recognisedIccSpaceId,
  recoverChannelsFromRgb,
  resolveMismatch,
  sniffIccContainer,
  stripIccFromContainer,
  stripPngIcc,
  type WorkingSpaceId,
  workingSpace,
} from '@dockflow/plugin-image/functions/image-colour';
import { convertDocPixels, convertToProfile, type WorkingProfile } from './image-color';
import type { ImageDocument } from './image-core';
import { embedJxlIcc, extractJxlIcc, stripJxlIcc } from './image-jxl';

export type { ColourPolicy, ProfileOnOpenAction };
export { DEFAULT_COLOUR_POLICY, normalizeColourPolicy };

export interface IccExportOptions {
  /** Embed the profile; defaults to true where the format carries one. */
  embed?: boolean | undefined;
  /** Space to embed; `document` (default) keeps the document space. */
  space?: WorkingProfile | 'document' | undefined;
}

export interface EmbeddedProfileReport {
  name: string | null;
  recognisedSpaceId: WorkingSpaceId | null;
  /** Authored profile id (RGB/CMYK/gray) when recognised. */
  recognisedProfileId: AuthoredProfileId | null;
  profileBytes: number;
  action: ProfileOnOpenAction;
  mismatch: boolean;
  /** No embedded profile was present (missing-profile warning path). */
  missing: boolean;
  /** Policy asks for a dialog; `action` is the safe default applied. */
  needsDialog: boolean;
  note: string;
}

/** Formats that carry an authored ICC profile on export. */
export const ICC_EXPORT_FORMATS: readonly string[] = [...ICC_CONTAINER_FORMATS, 'png', 'jxl'];

export function iccExportSpace(doc: ImageDocument, options: IccExportOptions): WorkingProfile {
  return options.space && options.space !== 'document' ? options.space : (doc.profile ?? 'srgb');
}

/**
 * Document converted into the export space when it differs. Pixel
 * conversion runs on the 8-bit layer previews, so a 16/32-bit
 * document converting space at export refuses by name rather than
 * spending its float masters; embedding its own space always works.
 */
export async function convertDocForIccExport(
  doc: ImageDocument,
  format: string,
  options: IccExportOptions,
): Promise<ImageDocument> {
  const space = iccExportSpace(doc, options);
  if (space === (doc.profile ?? 'srgb')) return doc;
  if ((doc.bitDepth ?? 8) > 8)
    throw new Error(
      `ICC export refused for ${format.toUpperCase()}: converting a ${doc.bitDepth}-bit document to ${workingSpace(space).name} at export would spend its float masters. Convert the document profile first, or embed its own space.`,
    );
  return convertToProfile(doc, space);
}

/** Embed the authored profile for `space` into encoded export bytes. */
export function embedProfileInExport(
  format: string,
  buffer: Buffer,
  space: WorkingProfile,
): Buffer {
  const profile = buildIccProfile(space);
  if (format === 'png')
    return Buffer.from(
      embedPngIcc(
        new Uint8Array(buffer),
        workingSpace(space).name,
        new Uint8Array(deflateSync(profile)),
      ),
    );
  return Buffer.from(embedIccInContainer(format, new Uint8Array(buffer), profile));
}

/**
 * Apply the ICC export policy to encoded bytes: embed by default
 * where the format carries a profile, refuse by name when embedding
 * was explicitly requested for a format that cannot carry one.
 */
export function applyIccExportPolicy(
  format: string,
  buffer: Buffer,
  doc: ImageDocument,
  options: IccExportOptions,
): Buffer {
  if (options.embed === false) return buffer;
  // JPEG XL carries its profile from the encode step itself (the
  // PNG intermediate's iCCP chunk); there is no box to add after.
  if (format === 'jxl') return buffer;
  if (!ICC_EXPORT_FORMATS.includes(format)) {
    if (options.embed === true)
      return embedProfileInExport(format, buffer, iccExportSpace(doc, options));
    return buffer;
  }
  return embedProfileInExport(format, buffer, iccExportSpace(doc, options));
}

/** Embedded profile bytes in an opened file, or null when untagged. */
export interface EmbeddedProfile {
  profile: Uint8Array;
  name: string | null;
  recognisedSpaceId: WorkingSpaceId | null;
  recognisedProfile: RecognisedIccProfile | null;
  /** ICC colour-space signature (RGB/CMYK/GRAY/…), for policy mode. */
  colourSpace: string | null;
}

export function extractEmbeddedProfile(format: string, buffer: Buffer): EmbeddedProfile | null {
  let profile: Uint8Array | null = null;
  if (format === 'png') {
    const found = extractPngIccCompressed(new Uint8Array(buffer));
    if (found) {
      try {
        profile = new Uint8Array(inflateSync(found.compressed));
      } catch (error) {
        ignoreCaughtError(
          'extract embedded png icc',
          error,
          'malformed iCCP is an expected validation outcome',
        );
        profile = null;
      }
    }
  } else profile = extractIccFromContainer(format, new Uint8Array(buffer));
  if (!profile) return null;
  const parsed = parseIccProfile(profile);
  return {
    profile,
    name: parsed?.name ?? null,
    recognisedSpaceId: recognisedIccSpaceId(profile),
    recognisedProfile: recognisedIccProfile(profile),
    colourSpace: parsed?.colourSpace ?? null,
  };
}

/**
 * Embedded profile including JPEG XL, whose codestream profile is
 * extracted through ffmpeg/libjxl. Every other carrier is pure
 * container surgery and stays synchronous underneath.
 */
export async function extractEmbeddedProfileAsync(
  format: string,
  buffer: Buffer,
): Promise<EmbeddedProfile | null> {
  if (format !== 'jxl') return extractEmbeddedProfile(format, buffer);
  const profile = await extractJxlIcc(buffer);
  if (!profile) return null;
  const parsed = parseIccProfile(profile);
  return {
    profile,
    name: parsed?.name ?? null,
    recognisedSpaceId: recognisedIccSpaceId(profile),
    recognisedProfile: recognisedIccProfile(profile),
    colourSpace: parsed?.colourSpace ?? null,
  };
}

/**
 * Honour the embedded profile on open: use-embedded declares the
 * recognised space on the document, convert rewrites pixels into the
 * working space, assign/discard declare the working space over the
 * values. Without an explicit dialog choice the per-mode colour
 * policy decides (preserve / convert / off / ask); an unresolved
 * ask preserves the embedded profile and reports `needsDialog`, so
 * API callers see the dialog was owed instead of a silent convert.
 * The embedded name is preserved on the document unless discarded,
 * so an unrecognised profile stays visible and re-export can be
 * decided later.
 */
export async function honourProfileOnOpen(
  doc: ImageDocument,
  format: string,
  buffer: Buffer,
  options: {
    action?: ProfileOnOpenAction | undefined;
    workingSpaceId?: WorkingProfile | undefined;
    policy?: ColourPolicy | undefined;
  } = {},
): Promise<{ doc: ImageDocument; profile: EmbeddedProfileReport | null }> {
  const workingSpaceId = options.workingSpaceId ?? 'srgb';
  const policy = options.policy ?? DEFAULT_COLOUR_POLICY;
  const embedded = await extractEmbeddedProfileAsync(format, buffer);
  if (!embedded) {
    if (!policy.askOnMissing || options.action) return { doc, profile: null };
    return {
      doc: { ...doc, profile: workingSpaceId },
      profile: {
        name: null,
        recognisedSpaceId: null,
        recognisedProfileId: null,
        profileBytes: 0,
        action: 'assign',
        mismatch: false,
        missing: true,
        needsDialog: true,
        note: 'No embedded profile; missing-profile warning asks before assigning the working space.',
      },
    };
  }
  const resolved = resolveMismatch(
    policy,
    colourPolicyMode(embedded.colourSpace),
    embedded.name,
    workingSpace(workingSpaceId).name,
  );
  const policyAction: ProfileOnOpenAction =
    resolved.action === 'ask' ? 'use-embedded' : resolved.action;
  const plan = planProfileOnOpen({
    embeddedName: embedded.name,
    recognisedSpaceId: embedded.recognisedSpaceId,
    recognisedProfile: embedded.recognisedProfile,
    workingSpaceId,
    action: options.action ?? policyAction,
  });
  let next = doc;
  if (plan.convertFromSpaceId || plan.convertFromProfileId) {
    if (doc.layers.some((layer) => layer.floatTiffBase64))
      throw new Error(
        `Convert to working space refused for ${format.toUpperCase()}: the opened document carries float masters, and profile conversion runs on 8-bit previews. Use embedded or assign instead.`,
      );
    next = plan.convertFromSpaceId
      ? await convertToProfile({ ...doc, profile: plan.convertFromSpaceId }, workingSpaceId)
      : await convertDocFromAuthoredProfile(doc, embedded.profile, workingSpaceId);
  }
  next = {
    ...next,
    profile: plan.documentSpaceId,
    ...(plan.documentMode ? { colorMode: plan.documentMode } : {}),
    ...(plan.convertFromProfileId ? { colorMode: 'rgb' as const } : {}),
    embeddedProfileName: plan.action === 'discard' ? undefined : (embedded.name ?? undefined),
  };
  const needsDialog = !options.action && resolved.needsDialog;
  return {
    doc: next,
    profile: {
      name: embedded.name,
      recognisedSpaceId: embedded.recognisedSpaceId,
      recognisedProfileId: embedded.recognisedProfile?.id ?? null,
      profileBytes: embedded.profile.length,
      action: plan.action,
      mismatch: plan.mismatch,
      missing: false,
      needsDialog,
      note: needsDialog ? `${plan.note} ${resolved.reason}` : plan.note,
    },
  };
}

/**
 * Convert a document's pixels from a recognised authored CMYK/gray
 * profile into the working space through its A2B LUT. Channel
 * values are recovered from the RGB backing store (gray exact,
 * CMYK separation recovered with full grey-component replacement —
 * the original K separation is not stored).
 */
export async function convertDocFromAuthoredProfile(
  doc: ImageDocument,
  profile: Uint8Array,
  workingSpaceId: WorkingProfile,
): Promise<ImageDocument> {
  const recognised = recognisedIccProfile(profile);
  if (!recognised || (recognised.kind === 'rgb' && recognised.id !== 'dockflow-custom-rgb'))
    throw new Error(
      `ICC conversion refused: profile "${parseIccProfile(profile)?.name ?? 'unnamed'}" is not a recognised Dockflow-authored CMYK/gray/custom-RGB profile.`,
    );
  if (recognised.kind === 'rgb')
    return convertDocPixels(doc, (rgb) =>
      convertChannelsFromProfile(profile, [...rgb], workingSpaceId),
    );
  const kind = recognised.kind;
  return convertDocPixels(doc, (rgb) =>
    convertChannelsFromProfile(profile, recoverChannelsFromRgb(kind, rgb), workingSpaceId),
  );
}

/**
 * Bytes with the embedded profile removed, for decoding stored pixel
 * values: sharp/libvips honours an embedded profile by converting to
 * sRGB, which would double-convert once the open decision declares
 * or converts from the embedded space itself. JPEG XL strips
 * through the async path (`stripProfileFromFile`); its decoder
 * intermediate carries the profile as PNG iCCP, which callers strip
 * there.
 */
export function stripEmbeddedProfile(format: string, buffer: Buffer): Buffer {
  if (format === 'png') return Buffer.from(stripPngIcc(new Uint8Array(buffer)));
  return Buffer.from(stripIccFromContainer(format, new Uint8Array(buffer)));
}

// --- Per-account colour policy persistence ---------------------------------
// `_colour-policy.json` beside the account's image documents, like
// the accessibility preferences; excluded from the document list by
// its underscore name. Junk-tolerant on load.

const policyRoot = join(process.cwd(), 'data', 'image-docs');
const policyDirFor = (userId: string) => join(policyRoot, userId.replace(/[^\w-]/g, ''));
const policyFileFor = (userId: string) => join(policyDirFor(userId), '_colour-policy.json');

export async function loadColourPolicy(userId: string): Promise<ColourPolicy> {
  try {
    return normalizeColourPolicy(JSON.parse(await readFile(policyFileFor(userId), 'utf8')));
  } catch {
    return normalizeColourPolicy(null);
  }
}

export async function saveColourPolicy(userId: string, input: unknown): Promise<ColourPolicy> {
  const normalized = normalizeColourPolicy(input);
  await mkdir(policyDirFor(userId), { recursive: true });
  await writeFile(policyFileFor(userId), JSON.stringify(normalized));
  return normalized;
}

// --- Embed/strip a profile in an existing file ------------------------------

export interface ProfileFileResult {
  format: string;
  profileName: string | null;
  recognisedSpaceId: WorkingSpaceId | null;
  recognisedProfileId: AuthoredProfileId | null;
  bytes: number;
  dataBase64: string;
}

/**
 * Embed the authored profile for `space` into an existing file's
 * bytes: container surgery for JPEG/PNG/PSD/PSB/TIFF/WebP/AVIF/HEIC,
 * lossless ffmpeg/libjxl re-encode for JPEG XL. Formats with no ICC
 * carrier refuse by name. Pixel values are unchanged — embedding
 * declares the space the values already live in.
 */
export async function embedProfileInFile(
  buffer: Buffer,
  space: AuthoredProfileId,
  options: AuthoredProfileOptions = {},
): Promise<ProfileFileResult> {
  const format = sniffIccContainer(new Uint8Array(buffer));
  if (!format || format === 'icc')
    throw new Error(
      'ICC profile embed refused: the file is not a recognised image container ' +
        '(JPEG/PNG/PSD/PSB/TIFF/WebP/AVIF/HEIC/JPEG XL carry a profile).',
    );
  const profile = buildAuthoredIccProfile(space, options);
  const embedded =
    format === 'jxl'
      ? await embedJxlIcc(buffer, profile, authoredProfileName(space))
      : format === 'png'
        ? Buffer.from(
            embedPngIcc(
              new Uint8Array(buffer),
              authoredProfileName(space),
              new Uint8Array(deflateSync(profile)),
            ),
          )
        : Buffer.from(embedIccInContainer(format, new Uint8Array(buffer), profile));
  const extracted = await extractEmbeddedProfileAsync(format, embedded);
  return {
    format,
    profileName: extracted?.name ?? null,
    recognisedSpaceId: extracted?.recognisedSpaceId ?? null,
    recognisedProfileId: extracted?.recognisedProfile?.id ?? null,
    bytes: embedded.length,
    dataBase64: embedded.toString('base64'),
  };
}

/** Existing file bytes with the embedded profile removed. */
export async function stripProfileFromFile(buffer: Buffer): Promise<ProfileFileResult> {
  const format = sniffIccContainer(new Uint8Array(buffer));
  if (!format || format === 'icc')
    throw new Error(
      'ICC profile strip refused: the file is not a recognised image container ' +
        '(JPEG/PNG/PSD/PSB/TIFF/WebP/AVIF/HEIC/JPEG XL carry a profile).',
    );
  const stripped =
    format === 'jxl' ? await stripJxlIcc(buffer) : stripEmbeddedProfile(format, buffer);
  return {
    format,
    profileName: null,
    recognisedSpaceId: null,
    recognisedProfileId: null,
    bytes: stripped.length,
    dataBase64: stripped.toString('base64'),
  };
}
