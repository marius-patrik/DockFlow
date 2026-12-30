export type CustomConstraintKind =
  | 'clearance'
  | 'creepage'
  | 'track_width'
  | 'via_diameter'
  | 'via_count'
  | 'hole_size'
  | 'hole_clearance'
  | 'edge_clearance'
  | 'silk_clearance'
  | 'courtyard_clearance'
  | 'diff_pair_gap'
  | 'length'
  | 'skew'
  | 'zone_connection'
  | 'annular_width'
  | 'hole_to_hole'
  | 'physical_clearance'
  | 'physical_hole_clearance'
  | 'text_height'
  | 'text_thickness'
  | 'thermal_relief_gap'
  | 'thermal_spoke_width'
  | 'min_resolved_spokes'
  | 'disallow';

export interface CustomConstraint {
  kind: CustomConstraintKind;
  min?: number | undefined;
  opt?: number | undefined;
  max?: number | undefined;
  /** Enum value for `zone_connection`; space-joined item kinds for `disallow`. */
  value?: string | undefined;
}

export type CustomRuleSeverity = 'error' | 'warning' | 'ignore';

export interface CustomRule {
  name: string;
  condition: string;
  constraints: CustomConstraint[];
  line: number;
  /** `(layer "F.Cu" …)` scope: rule only applies on these layers. */
  layers?: string[] | undefined;
  /** `(severity error|warning|ignore)`; default error. */
  severity?: CustomRuleSeverity | undefined;
}

export const DISALLOW_KINDS = [
  'track',
  'via',
  'pad',
  'zone',
  'text',
  'graphic',
  'hole',
  'footprint',
] as const;

export interface CustomRuleError {
  line: number;
  column: number;
  message: string;
}

export interface ParsedCustomRules {
  version: number;
  rules: CustomRule[];
  errors: CustomRuleError[];
}

export interface ConstraintSpec {
  kind: CustomConstraintKind;
  shape: 'length' | 'count' | 'enum' | 'disallow';
  description: string;
  enumValues?: string[] | undefined;
}

export const CUSTOM_RULE_CONSTRAINTS: ConstraintSpec[] = [
  { kind: 'clearance', shape: 'length', description: 'Minimum copper-to-copper clearance' },
  { kind: 'creepage', shape: 'length', description: 'Minimum surface creepage distance' },
  { kind: 'track_width', shape: 'length', description: 'Track width min/opt/max' },
  { kind: 'via_diameter', shape: 'length', description: 'Via diameter min/max' },
  { kind: 'via_count', shape: 'count', description: 'Maximum vias on the net' },
  { kind: 'hole_size', shape: 'length', description: 'Drill hole size min/max' },
  { kind: 'hole_clearance', shape: 'length', description: 'Hole-to-copper clearance' },
  { kind: 'edge_clearance', shape: 'length', description: 'Copper-to-board-edge clearance' },
  { kind: 'silk_clearance', shape: 'length', description: 'Silkscreen-to-copper clearance' },
  { kind: 'courtyard_clearance', shape: 'length', description: 'Courtyard-to-courtyard clearance' },
  { kind: 'diff_pair_gap', shape: 'length', description: 'Differential pair gap min/opt/max' },
  { kind: 'length', shape: 'length', description: 'Net length min/opt/max' },
  { kind: 'skew', shape: 'length', description: 'Maximum differential pair skew' },
  { kind: 'annular_width', shape: 'length', description: 'Via/pad annular ring width min/max' },
  { kind: 'hole_to_hole', shape: 'length', description: 'Drill edge to drill edge clearance' },
  {
    kind: 'physical_clearance',
    shape: 'length',
    description: 'Copper clearance regardless of net (same-net included)',
  },
  {
    kind: 'physical_hole_clearance',
    shape: 'length',
    description: 'Hole-to-copper clearance regardless of net',
  },
  { kind: 'text_height', shape: 'length', description: 'Board text height min/max' },
  { kind: 'text_thickness', shape: 'length', description: 'Board text stroke thickness min/max' },
  { kind: 'thermal_relief_gap', shape: 'length', description: 'Zone thermal relief gap min/max' },
  {
    kind: 'thermal_spoke_width',
    shape: 'length',
    description: 'Zone thermal spoke (bridge) width min/max',
  },
  {
    kind: 'min_resolved_spokes',
    shape: 'count',
    description: 'Minimum resolved thermal spokes on a zone connection',
  },
  {
    kind: 'disallow',
    shape: 'disallow',
    description: 'Item kinds forbidden where the condition matches',
    enumValues: [...DISALLOW_KINDS],
  },
  {
    kind: 'zone_connection',
    shape: 'enum',
    description: 'Zone pad connection style',
    enumValues: ['solid', 'thermal', 'none', 'thru-hole-thermal'],
  },
];

export const CONDITION_PROPERTIES = [
  'Net',
  'NetClass',
  'Layer',
  'Type',
  'Reference',
  'Value',
  'Width',
  'Hole_Size',
  'Diameter',
] as const;

export const CONDITION_FUNCTIONS = [
  'inNetClass',
  'existsOnLayer',
  'memberOf',
  'intersectsCourtyard',
  'intersectsArea',
] as const;

export const CUSTOM_RULES_EXAMPLE = `(version 1)
(rule "HV clearance"
  (condition "A.NetClass == 'HV' && B.NetClass == 'LV'")
  (constraint clearance (min 1mm))
  (constraint creepage (min 2mm)))
(rule "wide power tracks"
  (condition "A.NetClass == 'Power' && A.Type == 'track'")
  (constraint track_width (min 0.5mm) (opt 0.8mm)))
`;

export type RuleItemType =
  'track' | 'via' | 'pad' | 'zone' | 'footprint' | 'graphic' | 'text' | 'hole';

export interface RuleItem {
  type: RuleItemType;
  net: string;
  netClass: string;
  layer: string;
  reference: string;
  value: string;
  widthMm: number;
  holeMm: number;
  diameterMm: number;
  x: number;
  y: number;
}

export interface Token {
  kind: 'open' | 'close' | 'atom' | 'string';
  value: string;
  line: number;
  column: number;
}

export interface DruNode {
  head: string;
  args: Array<string | DruNode>;
  line: number;
  column: number;
}

export const LENGTH_RE = /^(-?\d+(?:\.\d+)?)(mm|mil|in|um)?$/i;

export type ConditionNode =
  | { kind: 'or' | 'and'; left: ConditionNode; right: ConditionNode }
  | { kind: 'not'; inner: ConditionNode }
  | {
      kind: 'compare';
      side: 'A' | 'B';
      property: string;
      op: string;
      literal: string | number;
    }
  | { kind: 'call'; side: 'A' | 'B'; fn: string; arg: string };

export const NUMERIC_PROPERTIES = new Set(['Width', 'Hole_Size', 'Diameter']);
