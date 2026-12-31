import { themeInfo } from '@dockflow/client/lib/theme-info';
import { themeToXml } from '@dockflow/client/lib/theme-to-xml';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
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
