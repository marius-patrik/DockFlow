import { decodeXml } from './decode-xml';
import type { UpnpItem } from './video-streaming';
import { xmlTag } from './video-streaming-xml-tag';

/** Parse a DIDL-Lite browse result (containers + playable items). */
export function parseDidlLite(xml: string): UpnpItem[] {
  const items: UpnpItem[] = [];
  const attr = (attrs: string, name: string): string | null =>
    attrs.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? null;
  for (const match of xml.matchAll(/<(container|item)\s([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const [, kind, attrs = '', body = ''] = match;
    const res = body.match(/<res\s([^>]*)>([\s\S]*?)<\/res>/);
    const protocolInfo = res ? attr(res[1] ?? '', 'protocolInfo') : null;
    const duration = res ? attr(res[1] ?? '', 'duration') : null;
    const durationParts = duration?.split(':').map(Number);
    items.push({
      id: attr(attrs, 'id') ?? '',
      parentId: attr(attrs, 'parentID'),
      title: xmlTag(body, 'title') ?? '(untitled)',
      kind: kind as 'container' | 'item',
      resourceUrl: res ? decodeXml((res[2] ?? '').trim()) : null,
      mimeType: protocolInfo?.split(':')[2] ?? null,
      durationSec:
        durationParts && durationParts.length === 3 && durationParts.every(Number.isFinite)
          ? (durationParts[0] ?? 0) * 3600 + (durationParts[1] ?? 0) * 60 + (durationParts[2] ?? 0)
          : null,
      sizeBytes: res && attr(res[1] ?? '', 'size') ? Number(attr(res[1] ?? '', 'size')) : null,
      childCount: attr(attrs, 'childCount') ? Number(attr(attrs, 'childCount')) : null,
    });
  }
  return items;
}
