import { foldEnrichmentText } from './fold-enrichment-text';

/** Album title with variant/edition markers removed, for grouping and
 *  discography matching ("Zhůra (Deluxe)" and "Zhůra" are one release). */
export function albumBaseTitle(title: string): string {
  const stripped = title
    .replace(
      /[([][^)\]]*\b(deluxe|remaster(?:ed)?|expanded|anniversary|explicit|clean|edition|version|bonus|reissue|special|limited|collector'?s?)\b[^)\]]*[)\]]/gi,
      ' ',
    )
    .replace(/\s[-–—]\s*(deluxe|remaster(?:ed)?|expanded|anniversary|explicit|clean).*$/i, ' ')
    .replace(/\b(deluxe|remastered|expanded) edition\b/gi, ' ');
  return foldEnrichmentText(stripped) || foldEnrichmentText(title);
}
