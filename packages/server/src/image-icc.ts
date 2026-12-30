/**
 * ICC embed/extract/honour for PSD/PSB, TIFF, WebP and AVIF (PLAN 27),
 * joining JPEG APP2, PNG iCCP and JPEG 2000 restricted-ICC. Export
 * embeds the authored binary profile for the document space (or a
 * chosen space, converting pixels first); open extracts the embedded
 * profile and applies the use-embedded / convert / assign / discard
 * decision. Container surgery is pure client lib; this module is the
 * server policy around it.
 */
import { deflateSync, inflateSync } from 'node:zlib';
import {
  buildIccProfile,
  embedIccInContainer,
  embedPngIcc,
  extractIccFromContainer,
  extractPngIccCompressed,
  ICC_CONTAINER_FORMATS,
  type ProfileOnOpenAction,
  parseIccProfile,
  planProfileOnOpen,
  recognisedIccSpaceId,
  stripIccFromContainer,
  stripPngIcc,
  type WorkingSpaceId,
  workingSpace,
} from '@dockflow/client/lib/image-colour';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { convertToProfile, type WorkingProfile } from './image-color';
import type { ImageDocument } from './image-core';

export type { ProfileOnOpenAction };

export interface IccExportOptions {
  /** Embed the profile; defaults to true where the format carries one. */
  embed?: boolean | undefined;
  /** Space to embed; `document` (default) keeps the document space. */
  space?: WorkingProfile | 'document' | undefined;
}

export interface EmbeddedProfileReport {
  name: string | null;
  recognisedSpaceId: WorkingSpaceId | null;
  profileBytes: number;
  action: ProfileOnOpenAction;
  mismatch: boolean;
  note: string;
}

/** Formats that carry an authored ICC profile on export. */
export const ICC_EXPORT_FORMATS: readonly string[] = [...ICC_CONTAINER_FORMATS, 'png'];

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
  if (!ICC_EXPORT_FORMATS.includes(format)) {
    if (options.embed === true)
      return embedProfileInExport(format, buffer, iccExportSpace(doc, options));
    return buffer;
  }
  return embedProfileInExport(format, buffer, iccExportSpace(doc, options));
}

/** Embedded profile bytes in an opened file, or null when untagged. */
export function extractEmbeddedProfile(
  format: string,
  buffer: Buffer,
): { profile: Uint8Array; name: string | null; recognisedSpaceId: WorkingSpaceId | null } | null {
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
  return {
    profile,
    name: parseIccProfile(profile)?.name ?? null,
    recognisedSpaceId: recognisedIccSpaceId(profile),
  };
}

/**
 * Honour the embedded profile on open: use-embedded declares the
 * recognised space on the document, convert rewrites pixels into the
 * working space, assign/discard declare the working space over the
 * values. The embedded name is preserved on the document unless
 * discarded, so an unrecognised profile stays visible and re-export
 * can be decided later.
 */
export async function honourProfileOnOpen(
  doc: ImageDocument,
  format: string,
  buffer: Buffer,
  options: {
    action?: ProfileOnOpenAction | undefined;
    workingSpaceId?: WorkingProfile | undefined;
  } = {},
): Promise<{ doc: ImageDocument; profile: EmbeddedProfileReport | null }> {
  const embedded = extractEmbeddedProfile(format, buffer);
  if (!embedded) return { doc, profile: null };
  const workingSpaceId = options.workingSpaceId ?? 'srgb';
  const plan = planProfileOnOpen({
    embeddedName: embedded.name,
    recognisedSpaceId: embedded.recognisedSpaceId,
    workingSpaceId,
    action: options.action,
  });
  let next = doc;
  if (plan.convertFromSpaceId) {
    if (doc.layers.some((layer) => layer.floatTiffBase64))
      throw new Error(
        `Convert to working space refused for ${format.toUpperCase()}: the opened document carries float masters, and profile conversion runs on 8-bit previews. Use embedded or assign instead.`,
      );
    next = await convertToProfile({ ...doc, profile: plan.convertFromSpaceId }, workingSpaceId);
  }
  next = {
    ...next,
    profile: plan.documentSpaceId,
    embeddedProfileName: plan.action === 'discard' ? undefined : (embedded.name ?? undefined),
  };
  return {
    doc: next,
    profile: {
      name: embedded.name,
      recognisedSpaceId: embedded.recognisedSpaceId,
      profileBytes: embedded.profile.length,
      action: plan.action,
      mismatch: plan.mismatch,
      note: plan.note,
    },
  };
}

/**
 * Bytes with the embedded profile removed, for decoding stored pixel
 * values: sharp/libvips honours an embedded profile by converting to
 * sRGB, which would double-convert once the open decision declares
 * or converts from the embedded space itself.
 */
export function stripEmbeddedProfile(format: string, buffer: Buffer): Buffer {
  if (format === 'png') return Buffer.from(stripPngIcc(new Uint8Array(buffer)));
  return Buffer.from(stripIccFromContainer(format, new Uint8Array(buffer)));
}
