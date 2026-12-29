import type JSZip from 'jszip';
import { textRuns } from './text-runs';

export async function readNotes(
  zip: JSZip,
  slidePath: string,
  relsXml: string | undefined,
): Promise<string> {
  const target = relsXml?.match(/Target="([^"]*notesSlides\/[^"]+)"/)?.[1];
  if (!target) return '';
  const clean = target.replace(/^\//, '').replace(/^\.\.\//, '');
  const path = clean.startsWith('ppt/') ? clean : `ppt/${clean}`;
  const xml = await zip.file(path)?.async('string');
  if (!xml) return '';
  for (const m of xml.matchAll(/<p:sp>([\s\S]*?)<\/p:sp>/g)) {
    if (/<p:ph type="body"/.test(m[1] ?? '')) return textRuns(m[1] ?? '').trim();
  }
  void slidePath;
  return '';
}
