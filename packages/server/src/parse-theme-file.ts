import { themeFromXml } from '@dockflow/client/lib/theme-from-xml';
import JSZip from 'jszip';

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
