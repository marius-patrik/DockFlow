export interface LaunchConfiguration {
  name: string;
  type: string;
  request: 'launch' | 'attach';
  program?: string | undefined;
  args?: string[] | undefined;
  cwd?: string | undefined;
  env?: Record<string, string> | undefined;
  preLaunchTask?: string | undefined;
  postDebugTask?: string | undefined;
  /** Attach target: processId, port or url, depending on the adapter. */
  processId?: string | number | undefined;
  port?: number | undefined;
  url?: string | undefined;
  presentation?:
    | { group?: string | undefined; order?: number | undefined; hidden?: boolean | undefined }
    | undefined;
  [key: string]: unknown;
}

export interface LaunchCompound {
  name: string;
  configurations: string[];
  stopAll?: boolean | undefined;
  preLaunchTask?: string | undefined;
  presentation?:
    | { group?: string | undefined; order?: number | undefined; hidden?: boolean | undefined }
    | undefined;
}

export interface LaunchFile {
  version: string;
  configurations: LaunchConfiguration[];
  compounds: LaunchCompound[];
  inputs: Array<{ id: string; type: string; description?: string | undefined }>;
}

export interface LaunchIssue {
  code:
    | 'not-an-object'
    | 'missing-version'
    | 'missing-name'
    | 'missing-type'
    | 'invalid-request'
    | 'duplicate-name'
    | 'compound-unknown-configuration'
    | 'compound-empty'
    | 'attach-without-target'
    | 'unresolved-variable';
  message: string;
  /** Configuration/compound name the issue belongs to, when known. */
  name?: string | undefined;
}

export interface LaunchVariables {
  workspaceFolder?: string | undefined;
  workspaceFolderBasename?: string | undefined;
  file?: string | undefined;
  fileBasename?: string | undefined;
  fileDirname?: string | undefined;
  fileExtname?: string | undefined;
  relativeFile?: string | undefined;
  cwd?: string | undefined;
  env?: Record<string, string> | undefined;
  config?: Record<string, string> | undefined;
  /** Answers for `${input:id}` prompts, keyed by input id. */
  input?: Record<string, string> | undefined;
}

export const VARIABLE = /\$\{([^}]+)\}/g;

export interface ResolvedLaunch {
  name: string;
  kind: 'configuration' | 'compound';
  /** Configurations to start, in order (one for a plain config). */
  configurations: LaunchConfiguration[];
  /** preLaunchTasks to run first, compound task before member tasks. */
  preLaunchTasks: string[];
  stopAll: boolean;
  issues: LaunchIssue[];
}
