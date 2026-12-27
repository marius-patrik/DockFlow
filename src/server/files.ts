import { inspectionProcedures } from './files/inspection-procedures';
import { mutationProcedures } from './files/mutation-procedures';
import { searchProcedures } from './files/search-procedures';
import { t } from './procedure';

/**
 * Workspace file explorer procedures. Implementation lives one function
 * per file in `./files/`; this module only composes the router, so
 * importers and the MCP projection are unchanged.
 */
export const filesRouter = t.router({
  ...inspectionProcedures,
  ...mutationProcedures,
  ...searchProcedures,
});
