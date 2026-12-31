import { atom } from '@dockflow/lib/pcb/atom';
import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { list } from '@dockflow/lib/pcb/list';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { colorValue } from '@dockflow/lib/pcb/schematic/color-value';
import { newUuid } from '@dockflow/lib/pcb/schematic/new-uuid';
import { parseRuleParamValue } from '@dockflow/lib/pcb/schematic/parse-rule-param-value';
import {
  LABEL_SHAPES,
  type LabelShape,
  type NetClassRuleParams,
  RULE_PARAM_PROPERTIES,
  type SchematicLabel,
} from '@dockflow/lib/pcb/schematic/schematic-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseLabel(
  node: SList,
  kind: 'label' | 'global_label' | 'hierarchical_label' | 'netclass_flag',
): SchematicLabel {
  const at = childList(node, 'at');
  const shape = scalarAt(childList(node, 'shape') ?? node, 1);
  const effects = childList(node, 'effects');
  const font = effects ? childList(effects, 'font') : undefined;
  const size = font ? childList(font, 'size') : undefined;
  const justifyNode = effects ? childList(effects, 'justify') : undefined;
  const justify = justifyNode
    ? justifyNode.items
        .slice(1)
        .map((item) => scalarAt(list(atom('x'), item), 1))
        .find((value) => value === 'left' || value === 'right')
    : undefined;
  const fontSize = Number(size && scalarAt(size, 1));
  const angle = Number(at && scalarAt(at, 3));
  const color = colorValue(font ? childList(font, 'color') : undefined);
  const ruleParams: NetClassRuleParams = {};
  let netClass: string | undefined;
  if (kind === 'netclass_flag') {
    netClass = scalarAt(node, 1) ?? '';
    for (const property of childLists(node, 'property')) {
      const key = (scalarAt(property, 1) ?? '').toLowerCase().replace(/[\s-]/g, '_');
      const value = scalarAt(property, 2) ?? '';
      if (key === 'netclass' || key === 'net_class') netClass = value;
      const param = RULE_PARAM_PROPERTIES[key];
      if (param) {
        const parsed = parseRuleParamValue(value);
        if (parsed !== null) ruleParams[param] = param === 'priority' ? Math.round(parsed) : parsed;
      }
    }
  }
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    text: scalarAt(node, 1) ?? '',
    x: Number(at && scalarAt(at, 1)) || 0,
    y: Number(at && scalarAt(at, 2)) || 0,
    kind,
    ...(shape && LABEL_SHAPES.has(shape) ? { shape: shape as LabelShape } : {}),
    ...(angle ? { angle } : {}),
    ...(justify ? { justify: justify as 'left' | 'right' } : {}),
    ...(fontSize > 0 && fontSize !== 1.27 ? { fontSize } : {}),
    ...(font && childList(font, 'bold') ? { bold: true } : {}),
    ...(font && childList(font, 'italic') ? { italic: true } : {}),
    ...(color ? { color } : {}),
    ...(kind === 'netclass_flag' ? { netClass: netClass ?? scalarAt(node, 1) ?? '' } : {}),
    ...(Object.keys(ruleParams).length ? { ruleParams } : {}),
  };
}
