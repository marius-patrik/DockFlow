/**
 * Custom design rules (`.kicad_dru`, slice 35,
 * .agents/requirements/kicad-custom-rules.md): parser with line/column errors,
 * canonical serializer, condition language over item descriptors,
 * constraint catalogue, file-order resolution with provenance, and
 * board item descriptors for DRC/tester. Pure; the server exposes it
 * as `kicad.setup.customRules*` (auto-MCP) and `runDrcFull` enforces
 * the resolved constraints.
 */

export type {
  CustomConstraint,
  CustomConstraintKind,
  CustomRule,
  CustomRuleError,
  CustomRuleSeverity,
  ParsedCustomRules,
  RuleItem,
  RuleItemType,
} from './custom-rules/part-01';
export {
  CONDITION_FUNCTIONS,
  CONDITION_PROPERTIES,
  CUSTOM_RULE_CONSTRAINTS,
  CUSTOM_RULES_EXAMPLE,
  DISALLOW_KINDS,
  emptyRuleItem,
  parseCustomRules,
  serializeCustomRules,
} from './custom-rules/part-01';
export type { ResolvedConstraint, RuleResolution } from './custom-rules/part-02';
export {
  boardRuleItems,
  compileCondition,
  conditionMatches,
  customClearanceMm,
  resolveCustomConstraints,
  uncoupledLengthMm,
} from './custom-rules/part-02';
