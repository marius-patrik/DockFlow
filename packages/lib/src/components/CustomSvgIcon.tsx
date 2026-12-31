import { iconSizeTokenClass } from '@dockflow/lib/icon-size-token';
import { sanitizeSvg } from '@dockflow/lib/sanitize-svg';
import { cn } from 'cn';
import { type CSSProperties, createElement, type ReactNode, useMemo } from 'react';

/**
 * Custom (uploaded / icon-pack) SVG icons, rendered as React elements
 * parsed from the sanitized markup — never injected as HTML. Parsing to
 * elements keeps `currentColor` and multi-colour fills working exactly
 * like the inline SVG did, with no innerHTML surface.
 */

const BLOCKED_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'link',
  'meta',
  'base',
  'form',
  'input',
  'button',
  'a',
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
  'style',
]);

function reactAttributeName(name: string): string | null {
  if (name === 'class') return 'className';
  if (name === 'xlink:href') return 'href';
  if (name.startsWith('xmlns') || name.startsWith('xml:')) return null;
  if (name.startsWith('data-') || name.startsWith('aria-')) return name;
  // stroke-width → strokeWidth, fill-rule → fillRule, viewBox stays viewBox.
  return name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

function parseStyle(style: string): CSSProperties {
  const properties: Record<string, string> = {};
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon <= 0) continue;
    const property = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (!property || !value || /url\s*\(|expression\s*\(/i.test(value)) continue;
    const key = property.startsWith('--')
      ? property
      : property.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    properties[key] = value;
  }
  return properties as CSSProperties;
}

function elementToReact(element: Element, key: string): ReactNode {
  const tag = element.localName;
  if (BLOCKED_TAGS.has(tag.toLowerCase())) return null;
  const props: Record<string, unknown> = { key };
  for (const attribute of element.attributes) {
    const name = attribute.name.toLowerCase();
    if (name.startsWith('on')) continue;
    if (
      (name === 'href' || name === 'xlink:href') &&
      !/^(#|data:image\/)/i.test(attribute.value.trim())
    ) {
      continue;
    }
    const reactName = reactAttributeName(attribute.name);
    if (!reactName) continue;
    props[reactName] = reactName === 'style' ? parseStyle(attribute.value) : attribute.value;
  }
  const children: ReactNode[] = [];
  let childIndex = 0;
  for (const node of element.childNodes) {
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      if (text.trim()) children.push(text);
    } else if (node.nodeType === 1) {
      children.push(elementToReact(node as Element, `${key}-${childIndex++}`));
    }
  }
  return createElement(tag, props, ...children);
}

function parseSvgToReact(svg: string): ReactNode {
  if (typeof DOMParser === 'undefined') return null;
  const document = new DOMParser().parseFromString(sanitizeSvg(svg), 'image/svg+xml');
  const root = document.documentElement;
  if (root.localName !== 'svg' || document.querySelector('parsererror')) return null;
  return elementToReact(root, 'svg');
}

export function CustomSvgIcon({
  svg,
  size,
  className,
  color,
}: {
  svg: string;
  size?: number | undefined;
  className?: string | undefined;
  color?: string | undefined;
}) {
  const icon = useMemo(() => parseSvgToReact(svg), [svg]);
  return (
    <span
      aria-hidden="true"
      data-icon=""
      className={cn(
        'inline-flex shrink-0 [&_svg]:size-full!',
        !/(?:^|[\s:])(?:size-|[hw]-)/.test(className ?? '') && iconSizeTokenClass(size),
        className,
      )}
      style={{ color }}
    >
      {icon ?? (
        // Unparseable markup (or no DOMParser): an inert image rendering
        // of the sanitized SVG instead of injected HTML.
        <img
          alt=""
          className="size-full"
          src={`data:image/svg+xml;utf8,${encodeURIComponent(sanitizeSvg(svg))}`}
        />
      )}
    </span>
  );
}
