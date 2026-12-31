import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { createElement, type ReactElement } from 'react';
import { withContentKeys } from '@/lib/with-content-keys';
import { slideIcon } from '../../../functions/slide-illustrations';
import type { SlideShape } from '../../../functions/slide-model';
import { ICON_ATTRIBUTES, ICON_ELEMENTS } from './part-01';

/**
 * Render built-in catalogue icon markup as React elements through an
 * element/attribute allowlist, instead of injecting it as raw HTML.
 * Catalogue entries are self-closing shapes with quoted attributes;
 * anything outside the allowlist is dropped.
 */
function iconElements(markup: string): ReactElement[] {
  const elements: Array<{ tag: string; attrs: Record<string, string> }> = [];
  for (const match of markup.matchAll(/<([a-z]+)((?:\s+[a-z]+="[^"]*")*)\s*\/>/g)) {
    const [, tag, attrText] = match;
    if (!tag || !ICON_ELEMENTS.has(tag)) continue;
    const attrs: Record<string, string> = {};
    for (const attr of (attrText ?? '').matchAll(/([a-z]+)="([^"]*)"/g)) {
      const [, name, value] = attr;
      if (name && value !== undefined && ICON_ATTRIBUTES.has(name)) attrs[name] = value;
    }
    elements.push({ tag, attrs });
  }
  return withContentKeys(elements, (element) => JSON.stringify(element)).map(({ key, item }) =>
    createElement(item.tag, { key, ...item.attrs }),
  );
}

export function IconView({ shape }: { shape: SlideShape }) {
  const found = slideIcon(shape.iconId);
  if (!found) return null;
  return (
    <svg
      className="h-full w-full"
      viewBox="0 0 24 24"
      fill="none"
      stroke={shape.iconColor}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={shape.altText || found.title}
    >
      {iconElements(found.path)}
    </svg>
  );
}
