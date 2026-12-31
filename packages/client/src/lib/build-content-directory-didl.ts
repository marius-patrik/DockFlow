import { dlnaClassForKind } from './dlna-class-for-kind';
import { escapeXml } from './escape-xml';
import { formatRelTime } from './format-rel-time';
import type { DlnaLibraryItem } from './video-cast';

/** DIDL-Lite for a Browse of the root container (the whole library). */
export function buildContentDirectoryDidl(
  items: DlnaLibraryItem[],
  itemUrl: (item: DlnaLibraryItem) => string,
): string {
  const entries = items
    .map((item) => {
      const resAttrs = [
        `protocolInfo="http-get:*:${escapeXml(item.mimeType)}:DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000"`,
        item.durationSec !== null ? `duration="${formatRelTime(item.durationSec)}"` : '',
        item.sizeBytes !== null ? `size="${item.sizeBytes}"` : '',
        item.width && item.height ? `resolution="${item.width}x${item.height}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return (
        `<item id="item-${item.id}" parentID="0" restricted="1">` +
        `<dc:title>${escapeXml(item.title)}</dc:title>` +
        `<upnp:class>${dlnaClassForKind(item.kind)}</upnp:class>` +
        `<res ${resAttrs}>${escapeXml(itemUrl(item))}</res></item>`
      );
    })
    .join('');
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">' +
    entries +
    '</DIDL-Lite>'
  );
}
