/**
 * VS Code `contributes.viewsContainers` (parity §14, extension host
 * model): custom view containers an extension declares for the
 * activity bar, the panel, or the secondary side bar, each with an
 * id that `contributes.views` then keys its views by. Rendering the
 * containers in the shell remains; this directory is the pure
 * engine (parse, merge, audit) over the contribution.
 */

export type ViewsContainerLocation = 'activitybar' | 'panel' | 'secondarySidebar';

export const VIEWS_CONTAINER_LOCATIONS: ViewsContainerLocation[] = [
  'activitybar',
  'panel',
  'secondarySidebar',
];

/** Built-in containers `contributes.views` may target without declaring one. */
export const BUILTIN_VIEW_CONTAINER_IDS = ['explorer', 'scm', 'debug', 'test'] as const;

export type ViewsContainerIcon = { kind: 'codicon'; id: string } | { kind: 'path'; path: string };

export interface ViewsContainer {
  id: string;
  title: string;
  location: ViewsContainerLocation;
  icon?: ViewsContainerIcon | undefined;
  /** Optional when-clause gating the container, preserved verbatim. */
  when?: string | undefined;
  /** Extension that declared it, when known. */
  extensionId?: string | undefined;
}

export interface ViewsContainersIssue {
  code:
    | 'not-an-object'
    | 'unknown-location'
    | 'location-not-array'
    | 'entry-not-object'
    | 'invalid-id'
    | 'reserved-id'
    | 'missing-title'
    | 'missing-icon'
    | 'invalid-icon'
    | 'invalid-when'
    | 'unknown-field'
    | 'duplicate-id';
  message: string;
  id?: string | undefined;
  location?: string | undefined;
}

export interface ParsedViewsContainers {
  containers: ViewsContainer[];
  issues: ViewsContainersIssue[];
}
