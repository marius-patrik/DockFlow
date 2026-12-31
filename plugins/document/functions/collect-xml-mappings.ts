import { collectContentControls } from './collect-content-controls';
import type { ContentControl, CustomXmlMap } from './content-controls';

function controlValueForXml(control: ContentControl): string {
  if (control.kind === 'checkbox') return control.checked ? 'true' : 'false';
  if (control.kind === 'repeating-section') return control.items.join('\n');
  if (control.kind === 'picture') return control.pictureSrc;
  return control.value;
}

/** Controls → map: every mapped control writes its value out. */
export function collectXmlMappings(doc: unknown): CustomXmlMap {
  const out: CustomXmlMap = {};
  for (const { control } of collectContentControls(doc)) {
    if (control.xmlMapping) out[control.xmlMapping] = controlValueForXml(control);
  }
  return out;
}
