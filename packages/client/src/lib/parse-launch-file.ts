import type {
  LaunchCompound,
  LaunchConfiguration,
  LaunchFile,
  LaunchIssue,
} from '@dockflow/plugin-code/functions/debug-launch';
import { isRecord } from './debug-launch-is-record';
import { str } from './debug-launch-str';

function parseConfigurations(
  raw: Record<string, unknown>,
  seen: Set<string>,
  issues: LaunchIssue[],
): LaunchConfiguration[] {
  const configurations: LaunchConfiguration[] = [];
  for (const entry of Array.isArray(raw.configurations) ? raw.configurations : []) {
    if (!isRecord(entry)) continue;
    const name = str(entry.name) ?? '';
    const request = entry.request;
    if (!name) {
      issues.push({ code: 'missing-name', message: 'configuration without a name' });
      continue;
    }
    if (seen.has(name)) {
      issues.push({
        code: 'duplicate-name',
        message: `duplicate configuration name "${name}"`,
        name,
      });
      continue;
    }
    seen.add(name);
    if (!str(entry.type)) {
      issues.push({ code: 'missing-type', message: `"${name}" has no debug "type"`, name });
    }
    if (request !== 'launch' && request !== 'attach') {
      issues.push({
        code: 'invalid-request',
        message: `"${name}" request must be "launch" or "attach"`,
        name,
      });
      continue;
    }
    const config = entry as LaunchConfiguration;
    if (
      request === 'attach' &&
      config.processId === undefined &&
      config.port === undefined &&
      !str(config.url)
    ) {
      issues.push({
        code: 'attach-without-target',
        message: `"${name}" attaches but names no processId, port or url`,
        name,
      });
    }
    configurations.push(config);
  }
  return configurations;
}

function parseCompounds(
  raw: Record<string, unknown>,
  configurations: LaunchConfiguration[],
  seen: Set<string>,
  issues: LaunchIssue[],
): LaunchCompound[] {
  const compounds: LaunchCompound[] = [];
  for (const entry of Array.isArray(raw.compounds) ? raw.compounds : []) {
    if (!isRecord(entry)) continue;
    const name = str(entry.name) ?? '';
    const members = (Array.isArray(entry.configurations) ? entry.configurations : [])
      .map((member) => str(member))
      .filter((member): member is string => member !== undefined);
    if (!name) {
      issues.push({ code: 'missing-name', message: 'compound without a name' });
      continue;
    }
    if (seen.has(name)) {
      issues.push({ code: 'duplicate-name', message: `duplicate name "${name}"`, name });
      continue;
    }
    seen.add(name);
    if (members.length === 0) {
      issues.push({
        code: 'compound-empty',
        message: `compound "${name}" lists no configurations`,
        name,
      });
    }
    for (const member of members) {
      if (!configurations.some((config) => config.name === member)) {
        issues.push({
          code: 'compound-unknown-configuration',
          message: `compound "${name}" references unknown configuration "${member}"`,
          name,
        });
      }
    }
    compounds.push({ ...(entry as unknown as LaunchCompound), name, configurations: members });
  }
  return compounds;
}

/** Parse an unknown launch.json payload into a normalised LaunchFile. */
export function parseLaunchFile(raw: unknown): { file: LaunchFile; issues: LaunchIssue[] } {
  if (!isRecord(raw)) {
    return {
      file: { version: '', configurations: [], compounds: [], inputs: [] },
      issues: [{ code: 'not-an-object', message: 'launch.json must be a JSON object' }],
    };
  }
  const issues: LaunchIssue[] = [];
  const version = str(raw.version) ?? '';
  if (!version) {
    issues.push({ code: 'missing-version', message: 'launch.json has no "version"' });
  }
  const seen = new Set<string>();
  const configurations = parseConfigurations(raw, seen, issues);
  const compounds = parseCompounds(raw, configurations, seen, issues);
  const inputs = (Array.isArray(raw.inputs) ? raw.inputs : [])
    .filter(isRecord)
    .map((input) => ({
      id: str(input.id) ?? '',
      type: str(input.type) ?? '',
      description: str(input.description),
    }))
    .filter((input) => input.id !== '');
  return { file: { version, configurations, compounds, inputs }, issues };
}
