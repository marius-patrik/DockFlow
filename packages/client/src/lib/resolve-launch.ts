import type {
  LaunchConfiguration,
  LaunchFile,
  LaunchIssue,
  LaunchVariables,
  ResolvedLaunch,
} from '@dockflow/plugin-code/functions/debug-launch';
import { substituteLaunchVariables } from './substitute-launch-variables';

/**
 * Resolve a picker selection (configuration or compound name) into
 * the configurations to start with variables substituted in
 * program/args/cwd/env. Unknown names and unresolved variables are
 * named issues and yield no configurations to start.
 */
export function resolveLaunch(
  file: LaunchFile,
  name: string,
  variables: LaunchVariables = {},
): ResolvedLaunch {
  const issues: LaunchIssue[] = [];
  const compound = file.compounds.find((entry) => entry.name === name);
  const single = file.configurations.find((entry) => entry.name === name);
  const members = compound
    ? compound.configurations
        .map((member) => file.configurations.find((config) => config.name === member))
        .filter((config): config is LaunchConfiguration => config !== undefined)
    : single
      ? [single]
      : [];
  if (!compound && !single) {
    issues.push({
      code: 'compound-unknown-configuration',
      message: `no launch configuration or compound named "${name}"`,
      name,
    });
    return {
      name,
      kind: 'configuration',
      configurations: [],
      preLaunchTasks: [],
      stopAll: false,
      issues,
    };
  }
  const substitute = (value: string | undefined, owner: string): string | undefined => {
    if (value === undefined) return undefined;
    const result = substituteLaunchVariables(value, variables);
    for (const variable of result.unresolved) {
      issues.push({
        code: 'unresolved-variable',
        message: `"${owner}" uses unresolved variable "\${${variable}}"`,
        name: owner,
      });
    }
    return result.value;
  };
  const configurations = members.map((config) => ({
    ...config,
    program: substitute(config.program, config.name),
    cwd: substitute(config.cwd, config.name),
    args: config.args?.map((arg) => substitute(arg, config.name) ?? arg),
    env: config.env
      ? Object.fromEntries(
          Object.entries(config.env).map(([key, value]) => [
            key,
            substitute(value, config.name) ?? value,
          ]),
        )
      : undefined,
  }));
  const preLaunchTasks = [
    ...(compound?.preLaunchTask ? [compound.preLaunchTask] : []),
    ...members
      .map((config) => config.preLaunchTask)
      .filter((task): task is string => task !== undefined && task !== ''),
  ];
  return {
    name,
    kind: compound ? 'compound' : 'configuration',
    configurations: issues.length > 0 ? [] : configurations,
    preLaunchTasks,
    stopAll: compound?.stopAll ?? false,
    issues,
  };
}
