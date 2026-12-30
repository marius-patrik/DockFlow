import type { SlideClipboardPayload } from '@dockflow/plugin-slide/functions/slide-clipboard';

export function clipboardPreview(payload: SlideClipboardPayload): string {
  if (payload.kind === 'text') return payload.text.slice(0, 80) || 'Text';
  if (payload.kind === 'slides') {
    const title = payload.slides[0]?.shapes.find((s) => s.role === 'title')?.text;
    return `${payload.slides.length} slide${payload.slides.length === 1 ? '' : 's'}${title ? `: ${title.slice(0, 48)}` : ''}`;
  }
  const first = payload.shapes[0];
  return `${payload.shapes.length} shape${payload.shapes.length === 1 ? '' : 's'}: ${(first?.text || first?.name || first?.kind || '').slice(0, 48)}`;
}
