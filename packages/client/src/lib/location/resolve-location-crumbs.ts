/**
 * Location breadcrumbs (UX §2, TODO row 37): the command centre always
 * answers "where am I" — workspace, then the active panel, or the
 * active file's path segments when a file is open (the panel title is
 * the file name there, so it would only repeat the last segment).
 * Every crumb carries its one-click navigation target: workspace opens
 * search, a panel crumb focuses that panel, folder segments open
 * Explorer, the file segment focuses its editor tab. In the Database
 * panel the trail extends workspace › panel › schema.table, so the
 * database location answers as precisely as a file path.
 */
export type LocationCrumbKind = 'workspace' | 'panel' | 'folder' | 'file' | 'table';

export interface LocationCrumb {
  id: string;
  kind: LocationCrumbKind;
  label: string;
  /** Panel id to focus, 'palette' for search, or null for the current file. */
  target: string | null;
  current: boolean;
}

export interface LocationInput {
  workspace: string;
  panelId: string | null;
  panelTitle: string | null;
  filePath: string | null;
  /** Selected table while the Database panel is active, else null. */
  databaseTable?: { schema: string; table: string } | null;
}

export function resolveLocationCrumbs(input: LocationInput): LocationCrumb[] {
  const crumbs: LocationCrumb[] = [
    {
      id: 'workspace',
      kind: 'workspace',
      label: input.workspace,
      target: 'palette',
      current: false,
    },
  ];
  const segments = (input.filePath ?? '').split('/').filter(Boolean);
  if (segments.length > 0) {
    segments.forEach((segment, index) => {
      const isFile = index === segments.length - 1;
      crumbs.push({
        id: segments.slice(0, index + 1).join('/'),
        kind: isFile ? 'file' : 'folder',
        label: segment,
        target: isFile ? input.panelId : 'files',
        current: isFile,
      });
    });
    return crumbs;
  }
  if (input.panelId && input.panelTitle) {
    const table = input.databaseTable ?? null;
    crumbs.push({
      id: `panel:${input.panelId}`,
      kind: 'panel',
      label: input.panelTitle,
      target: input.panelId,
      current: table === null,
    });
    if (table) {
      crumbs.push({
        id: `table:${table.schema}.${table.table}`,
        kind: 'table',
        label: `${table.schema}.${table.table}`,
        target: input.panelId,
        current: true,
      });
    }
  } else {
    const workspace = crumbs[0];
    if (workspace) workspace.current = true;
  }
  return crumbs;
}
