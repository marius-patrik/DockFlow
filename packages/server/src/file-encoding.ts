export const FILE_ENCODINGS = [
  'utf8',
  'utf8bom',
  'utf16le',
  'utf16be',
  'windows1250',
  'windows1252',
  'iso88591',
  'iso88592',
] as const;

export type FileEncoding = (typeof FILE_ENCODINGS)[number];

export const FILE_ENCODING_LABELS: Record<FileEncoding, string> = {
  utf8: 'UTF-8',
  utf8bom: 'UTF-8 with BOM',
  utf16le: 'UTF-16 LE',
  utf16be: 'UTF-16 BE',
  windows1250: 'Windows 1250',
  windows1252: 'Windows 1252',
  iso88591: 'ISO 8859-1',
  iso88592: 'ISO 8859-2',
};

export const SINGLE_BYTE_LABELS: Partial<Record<FileEncoding, string>> = {
  windows1250: 'windows-1250',
  windows1252: 'windows-1252',
  iso88591: 'iso-8859-1',
  iso88592: 'iso-8859-2',
};
