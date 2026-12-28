/**
 * Custom design rules (`.kicad_dru`, slice 35,
 * docs/plans/kicad-custom-rules.md): parser with line/column errors,
 * canonical serializer, condition language over item descriptors,
 * constraint catalogue, file-order resolution with provenance, and
 * board item descriptors for DRC/tester. Pure; the server exposes it
 * as `kicad.setup.customRules*` (auto-MCP) and `runDrcFull` enforces
 * the resolved constraints.
 */

/** Split into declaration parts under ./custom-rules/ so no single file is a god-file. */
export {
  CUSTOM_RULE_CONSTRAINTS,
  CONDITION_PROPERTIES,
  CONDITION_FUNCTIONS,
  CUSTOM_RULES_EXAMPLE,
  emptyRuleItem,
  parseRuleLength,
  parseCustomRules,
  serializeCustomRules,
} from './custom-rules/part-01';
export type {
  CustomConstraintKind,
  CustomConstraint,
  CustomRule,
  CustomRuleError,
  ParsedCustomRules,
  ConstraintSpec,
  RuleItemType,
  RuleItem,
} from './custom-rules/part-01';
export {
  compileCondition,
  conditionMatches,
  resolveCustomConstraints,
  customClearanceMm,
  boardRuleItems,
} from './custom-rules/part-02';
export type { ResolvedConstraint, RuleResolution } from './custom-rules/part-02';
