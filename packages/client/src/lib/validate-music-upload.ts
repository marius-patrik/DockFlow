import {
  DANGEROUS_EXTENSIONS,
  MUSIC_UPLOAD_FORMATS,
  MUSIC_UPLOAD_MAX_BYTES,
  type MusicUploadVerdict,
} from './music-privacy';
import { sniffMusicFormat } from './sniff-music-format';

/**
 * Upload gate: extension allowlist + decoded-size cap + magic-byte
 * agreement. Anything executable-shaped is refused before staging;
 * accepted files are only probed/decoded, never executed.
 */
export function validateMusicUpload(input: {
  filename: string;
  sizeBytes: number;
  header: ArrayLike<number>;
}): MusicUploadVerdict {
  const name = input.filename.split(/[\\/]/).pop() ?? '';
  const parts = name.toLowerCase().split('.');
  const ext = parts.length > 1 ? `.${parts[parts.length - 1]}` : '';
  if (!name || !ext) return { ok: false, reason: 'File has no extension' };
  // Double extensions hide the real type either way round.
  for (const part of parts.slice(1, -1)) {
    if (DANGEROUS_EXTENSIONS.has(`.${part}`) || MUSIC_UPLOAD_FORMATS[`.${part}`]) {
      return { ok: false, reason: `Double extension refused: ${name}` };
    }
  }
  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return { ok: false, reason: `Executable or archive files are not accepted: ${ext}` };
  }
  const format = MUSIC_UPLOAD_FORMATS[ext];
  if (!format) return { ok: false, reason: `Unsupported audio extension: ${ext}` };
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, reason: 'File is empty' };
  }
  if (input.sizeBytes > MUSIC_UPLOAD_MAX_BYTES) {
    return {
      ok: false,
      reason: `File is larger than ${Math.round(MUSIC_UPLOAD_MAX_BYTES / 1024 / 1024)} MB`,
    };
  }
  const sniffed = sniffMusicFormat(input.header);
  if (!sniffed) {
    return { ok: false, reason: 'File contents are not recognised audio' };
  }
  // ADTS AAC and MP3 share frame sync; m4a/mp4 containers sniff as m4a.
  const compatible =
    sniffed === format ||
    (format === 'aac' && sniffed === 'mp3') ||
    (format === 'mp3' && sniffed === 'aac');
  if (!compatible) {
    return {
      ok: false,
      reason: `Extension ${ext} does not match contents (${sniffed})`,
    };
  }
  return { ok: true, format };
}
