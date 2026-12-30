import type { ContentControl, DocNode } from './content-controls';
import { normalizeCustomXml } from './content-controls-normalize-custom-xml';
import { normalizeContentControl } from './normalize-content-control';

function mapDocControls(doc: unknown, map: (control: ContentControl) => ContentControl): unknown {
  const clone = JSON.parse(JSON.stringify(doc ?? { type: 'doc', content: [] })) as DocNode;
  const walk = (node: DocNode) => {
    if (node.type === 'contentControl') {
      node.attrs = { ...node.attrs, control: map(normalizeContentControl(node.attrs?.control)) };
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(clone);
  return clone;
}

function setControlValueFromXml(control: ContentControl, value: string): ContentControl {
  if (control.kind === 'checkbox') return { ...control, checked: value === 'true' };
  if (control.kind === 'repeating-section') {
    return { ...control, items: value ? value.split('\n') : [] };
  }
  if (control.kind === 'picture') return { ...control, pictureSrc: value };
  return { ...control, value };
}

function mapControlTree(
  control: ContentControl,
  map: (node: ContentControl) => ContentControl,
): ContentControl {
  const mapped = map(control);
  return { ...mapped, children: mapped.children.map((child) => mapControlTree(child, map)) };
}

/** Map → controls: every mapped control takes its custom-XML value. */
export function resolveXmlMappings(
  doc: unknown,
  customXml: unknown,
): { doc: unknown; applied: string[] } {
  const map = normalizeCustomXml(customXml);
  const applied: string[] = [];
  const next = mapDocControls(doc, (control) =>
    mapControlTree(control, (node) => {
      if (node.xmlMapping && node.xmlMapping in map) {
        applied.push(node.xmlMapping);
        return setControlValueFromXml(node, map[node.xmlMapping] ?? '');
      }
      return node;
    }),
  );
  return { doc: next, applied };
}
