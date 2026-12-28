/**
 * Custom design rules (`.kicad_dru`, slice 35,
 * docs/plans/kicad-custom-rules.md): parser with line/column errors,
 * canonical serializer, condition language over item descriptors,
 * constraint catalogue, file-order resolution with provenance, and
 * board item descriptors for DRC/tester. Pure; the server exposes it
 * as `kicad.setup.customRules*` (auto-MCP) and `runDrcFull` enforces
 * the resolved constraints.
 */

export type {
  ConstraintSpec,
  CustomConstraint,
  CustomConstraintKind,
  CustomRule,
  CustomRuleError,
  ParsedCustomRules,
  RuleItem,
  RuleItemType,
} from './custom-rules/part-01';
/** Split into declaration parts under ./custom-rules/ so no single file is a god-file. */
export {
  CONDITION_FUNCTIONS,
  CONDITION_PROPERTIES,
  CUSTOM_RULE_CONSTRAINTS,
  CUSTOM_RULES_EXAMPLE,
  emptyRuleItem,
  parseCustomRules,
  parseRuleLength,
  serializeCustomRules,
} from './custom-rules/part-01';
export type { ResolvedConstraint, RuleResolution } from './custom-rules/part-02';
export {
  boardRuleItems,
  compileCondition,
  conditionMatches,
  customClearanceMm,
  resolveCustomConstraints,
} from './custom-rules/part-02';
