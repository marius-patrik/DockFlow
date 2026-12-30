import { type LaunchVariables, VARIABLE } from '@dockflow/plugin-code/functions/debug-launch';

/**
 * Substitute VS Code variables in one string. Unknown/unanswered
 * variables stay in place and are named in `unresolved` — a launch
 * must refuse on those, not run with a literal `${file}` program.
 */
export function substituteLaunchVariables(
  value: string,
  variables: LaunchVariables,
): { value: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const substituted = value.replace(VARIABLE, (whole, rawName: string) => {
    const name = rawName.trim();
    const [scope, key] = name.includes(':')
      ? [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)]
      : [name, ''];
    let resolved: string | undefined;
    if (scope === 'env') resolved = variables.env?.[key];
    else if (scope === 'config') resolved = variables.config?.[key];
    else if (scope === 'input') resolved = variables.input?.[key];
    else {
      const table: Record<string, string | undefined> = {
        workspaceFolder: variables.workspaceFolder,
        workspaceFolderBasename: variables.workspaceFolderBasename,
        file: variables.file,
        fileBasename: variables.fileBasename,
        fileDirname: variables.fileDirname,
        fileExtname: variables.fileExtname,
        relativeFile: variables.relativeFile,
        cwd: variables.cwd,
        pathSeparator: '/',
      };
      resolved = table[scope];
    }
    if (resolved === undefined) {
      unresolved.push(name);
      return whole;
    }
    return resolved;
  });
  return { value: substituted, unresolved };
}
