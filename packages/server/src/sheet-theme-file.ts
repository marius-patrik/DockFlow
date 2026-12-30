import type { SheetWorkbook } from '@dockflow/client/lib/sheet-model';
import { themeFromXml } from '@dockflow/client/lib/theme-from-xml';
import { themeInfo } from '@dockflow/client/lib/theme-info';
import { themeToXml } from '@dockflow/client/lib/theme-to-xml';
import JSZip from 'jszip';

/** `.thmx` theme package build/parse (slice 17), server-side. */
export async function buildThemeFile(workbook: SheetWorkbook) {
  const theme = themeInfo(workbook).theme;
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      `</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>` +
      `</Relationships>`,
  );
  zip.file('theme/theme1.xml', themeToXml(theme));
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  return {
    fileName: `${theme.name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Theme'}.thmx`,
    dataBase64: bytes.toString('base64'),
  };
}

export async function parseThemeFile(bytes: Buffer) {
  // A bare theme XML part, or a .thmx zip carrying theme/theme1.xml.
  const text = bytes.toString('utf8');
  if (text.includes('<a:theme')) return themeFromXml(text);
  const zip = await JSZip.loadAsync(bytes);
  const part =
    zip.file('theme/theme1.xml') ??
    Object.values(zip.files).find((file) => /(^|\/)theme\d*\.xml$/i.test(file.name));
  if (!part) throw new Error('No theme part found in file (expected .thmx)');
  return themeFromXml(await part.async('string'));
}
