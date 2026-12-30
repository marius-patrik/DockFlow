import path from 'node:path';
import { WORKSPACE_ROOT } from './workspace-path';

/**
 * Active repo: the workspace context Files / Git / GitHub / Terminal
 * operate on (.agents/requirements/repo-selector.md). Persisted per account in
 * `data/active-repo/<userId>.json`; ids are validated against an
 * allowlist of roots, client-supplied paths are never accepted.
 */

export interface ActiveRepo {
  /** `local:<name>` (workspace folder) or `clone:<owner>/<repo>`. */
  id: string;
  label: string;
  /** GitHub `owner/repo` when the remote points at GitHub. */
  fullName: string | null;
}

export interface LocalRepo extends ActiveRepo {
  kind: 'workspace' | 'clone';
  isGit: boolean;
}

/** Parent of the Dockflow root: sibling workspace folders live here. */
export const PROJECTS_DIR = path.dirname(WORKSPACE_ROOT);

const DEFAULT_NAME = path.basename(WORKSPACE_ROOT);

export const DEFAULT_REPO: ActiveRepo = {
  id: `local:${DEFAULT_NAME}`,
  label: DEFAULT_NAME,
  fullName: null,
};

/** Dockflow-managed clones of GitHub repos. */
export const CLONES_DIR = path.join(WORKSPACE_ROOT, 'data', 'repos');

export const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

export const REPO_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

export const LOCAL_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

export interface ActiveRepoRecord {
  active: ActiveRepo;
  recent: ActiveRepo[];
}
