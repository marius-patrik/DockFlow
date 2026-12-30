/**
 * Custom design rules (`.kicad_dru`, slice 35,
 * .agents/notes/requirements/kicad-custom-rules.md): parser with line/column errors,
 * canonical serializer, condition language over item descriptors,
 * constraint catalogue, file-order resolution with provenance, and
 * board item descriptors for DRC/tester. Pure; the server exposes it
 * as `kicad.setup.customRules*` (auto-MCP) and `runDrcFull` enforces
 * the resolved constraints.
 */

export { boardRuleItems } from './custom-rules/board-rule-items';
export { compileCondition } from './custom-rules/compile-condition';
export { conditionMatches } from './custom-rules/condition-matches';
export { customClearanceMm } from './custom-rules/custom-clearance-mm';
export type {
  CustomRule,
  CustomRuleSeverity,
  RuleItem,
  RuleItemType,
} from './custom-rules/custom-rules-types';
/** Split into declaration parts under ./custom-rules/ so no single file is a god-file. */
export {
  CONDITION_FUNCTIONS,
  CONDITION_PROPERTIES,
  CUSTOM_RULE_CONSTRAINTS,
  CUSTOM_RULES_EXAMPLE,
  DISALLOW_KINDS,
} from './custom-rules/custom-rules-types';
export { emptyRuleItem } from './custom-rules/empty-rule-item';
export { parseCustomRules } from './custom-rules/parse-custom-rules';
export { resolveCustomConstraints } from './custom-rules/resolve-custom-constraints';
export { serializeCustomRules } from './custom-rules/serialize-custom-rules';
