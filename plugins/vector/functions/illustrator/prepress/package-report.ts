import type { VectorDocument } from '../model';
import { documentStatistics } from './document-statistics';
import { linkInventory } from './link-inventory';
import type { LinkEntry } from './prepress-types';
import { separations } from './separations';

/** Package manifest + human report (§1/§21): fonts, spot colours,
 * artboards and the real placed-image link inventory. */
export function packageReport(doc: VectorDocument): {
  fonts: string[];
  spotColors: string[];
  links: LinkEntry[];
  files: string[];
  report: string;
} {
  const stats = documentStatistics(doc);
  const sep = separations(doc);
  const fonts = stats.fonts as string[];
  const links = linkInventory(doc);
  const linkFile = (link: LinkEntry) =>
    `links/${(link.path.split('/').pop() || link.name).replace(/[^\w. -]+/g, '_')}.txt`;
  const files = [
    `${doc.name}.ai`,
    `${doc.name}.pdf`,
    'package-report.txt',
    ...fonts.map((font) => `fonts/${font}.txt`),
    ...(links.length ? ['links/link-report.txt', ...links.map(linkFile)] : []),
  ];
  const report = [
    `Dockflow package report — ${doc.name}`,
    `Colour mode: ${doc.colorMode.toUpperCase()} · Artboards: ${doc.artboards.length} · Raster effects: ${doc.rasterEffectsResolution} ppi`,
    `Bleed (pt): top ${doc.bleed.top}, right ${doc.bleed.right}, bottom ${doc.bleed.bottom}, left ${doc.bleed.left}`,
    `Objects: ${stats.objects} · Paths: ${stats.paths} · Anchor points: ${stats.anchorPoints} · Text objects: ${stats.textObjects}`,
    `Fonts used: ${fonts.length ? fonts.join(', ') : 'none'} (font files are referenced, not embedded; subsetting happens in PDF export)`,
    `Spot colours: ${sep.spotNames.length ? sep.spotNames.join(', ') : 'none'}`,
    `Plates: ${sep.plates.map((p) => p.name).join(', ')} · Max total ink: ${(sep.totalInkMax * 100).toFixed(0)}%`,
    links.length
      ? `Linked images: ${links.length} (${links.filter((l) => l.embedded).length} embedded, ${links.filter((l) => l.status === 'missing').length} missing, ${links.filter((l) => l.status === 'modified').length} modified)`
      : 'Linked images: none placed in this document.',
    ...links.map(
      (link) =>
        `  - ${link.name}: ${link.embedded ? 'embedded' : link.path || '(no path)'} · ${link.status} · ${link.format} ${link.colorSpace} · ${link.naturalWidth}×${link.naturalHeight}px at ${Math.round(link.placedWidth)}×${Math.round(link.placedHeight)}pt · ${link.effectivePpi} ppi effective`,
    ),
  ].join('\n');
  return { fonts, spotColors: sep.spotNames, links, files, report };
}
