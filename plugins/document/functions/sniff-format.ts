import { OOXML_DOC, OOXML_MACRO, OOXML_MACRO_TEMPLATE, OOXML_TEMPLATE } from './file-formats';
import { startsWith } from './file-formats-starts-with';

function containsAscii(bytes: Uint8Array, needle: string, limit = 65536): boolean {
  const haystack = new TextDecoder('latin1').decode(bytes.subarray(0, limit));
  return haystack.includes(needle);
}

/**
 * Detect the real format from magic bytes / content types. Returns the
 * format id, or null when the bytes say nothing conclusive (caller falls
 * back to the extension). OOXML flavours are told apart by the main-part
 * content type inside the zip, so a .docm renamed .docx is still macro-
 * enabled and the §20 security gate still applies.
 */
export function sniffFormat(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return 'pdf'; // %PDF
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return 'doc'; // OLE compound
  if (containsAscii(bytes, '{\\rtf', 16)) return 'rtf';
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    // Zip family: OOXML, ODT, XPS.
    if (containsAscii(bytes, 'application/vnd.oasis.opendocument.text')) return 'odt';
    if (containsAscii(bytes, OOXML_MACRO)) return 'docm';
    if (containsAscii(bytes, OOXML_MACRO_TEMPLATE)) return 'dotm';
    if (containsAscii(bytes, OOXML_TEMPLATE)) return 'dotx';
    if (containsAscii(bytes, OOXML_DOC)) return 'docx';
    if (containsAscii(bytes, 'word/document.xml')) return 'docx';
    if (containsAscii(bytes, 'FixedDocSeq.fdseq')) return 'xps';
    return null;
  }
  const head = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, 4096))
    .trimStart()
    .toLowerCase();
  if (head.startsWith('<!doctype html') || head.startsWith('<html')) return 'html';
  if (head.startsWith('<?xml')) return 'xml';
  if (head.includes('content-type: multipart/related')) return 'mhtml';
  return null;
}
