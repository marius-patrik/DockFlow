import type {
  ZoneIssue,
  ZoneState,
  ZoneStateItem,
  ZoneStateType,
  ZoneStateValue,
} from './simulation-repeat-zones';

function valueMatchesType(type: ZoneStateType, value: ZoneStateValue): boolean {
  switch (type) {
    case 'float':
      return typeof value === 'number' && Number.isFinite(value);
    case 'int':
      return typeof value === 'number' && Number.isInteger(value);
    case 'bool':
      return typeof value === 'boolean';
    case 'vector':
      return (
        Array.isArray(value) &&
        value.length === 3 &&
        value.every((component) => typeof component === 'number' && Number.isFinite(component))
      );
  }
}

/** Validate a state record against the declared zone state items. */
export function validateZoneState(items: readonly ZoneStateItem[], state: ZoneState): ZoneIssue[] {
  const issues: ZoneIssue[] = [];
  const declared = new Set<string>();
  for (const item of items) {
    if (declared.has(item.name)) {
      issues.push({
        code: 'duplicate-state-item',
        message: `State item "${item.name}" is declared more than once.`,
      });
    }
    declared.add(item.name);
    const value = state[item.name];
    if (value === undefined) {
      issues.push({
        code: 'missing-state-item',
        message: `State item "${item.name}" (${item.type}) has no value.`,
      });
    } else if (!valueMatchesType(item.type, value)) {
      issues.push({
        code: 'state-type-mismatch',
        message: `State item "${item.name}" is declared ${item.type} but holds ${JSON.stringify(value)}.`,
      });
    }
  }
  for (const name of Object.keys(state)) {
    if (!declared.has(name)) {
      issues.push({
        code: 'unknown-state-item',
        message: `State carries "${name}", which the zone does not declare.`,
      });
    }
  }
  return issues;
}
