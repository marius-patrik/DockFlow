import { checkLibraryIntegrity } from './check-library-integrity';
import { parseLibraryTable } from './parse-library-table';
import type { LibraryTablesView } from './project-settings';
import { resolveLibraryTables } from './resolve-library-tables';

/** Global + project library tables resolved with project shadowing. */
export function libraryTablesView(input: {
  globalSymbol?: string;
  globalFootprint?: string;
  projectSymbol?: string;
  projectFootprint?: string;
}): LibraryTablesView {
  const parse = (
    text: string | undefined,
    kind: 'symbol' | 'footprint',
    scope: 'global' | 'project',
  ) => (text?.trim() ? parseLibraryTable(text, kind, scope) : []);
  const global = [
    ...parse(input.globalSymbol, 'symbol', 'global'),
    ...parse(input.globalFootprint, 'footprint', 'global'),
  ];
  const project = [
    ...parse(input.projectSymbol, 'symbol', 'project'),
    ...parse(input.projectFootprint, 'footprint', 'project'),
  ];
  const { effective, shadowed } = resolveLibraryTables(global, project);
  return { effective, shadowed, issues: checkLibraryIntegrity(effective) };
}
