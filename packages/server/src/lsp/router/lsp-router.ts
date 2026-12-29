import { t } from '../../procedure';
import { completionProcedures } from './completion-procedures';
import { diagnosticsProcedure } from './diagnostics-procedure';
import { editProcedures } from './edit-procedures';
import { navigationProcedures } from './navigation-procedures';
import { serverProcedures } from './server-procedures';
import { symbolProcedures } from './symbol-procedures';

/**
 * lsp.* — language intelligence for agents, auto-projected as MCP
 * tools (ADR-0028). Same host sessions, buffers and host-access gate
 * as the editor. Results are compact: workspace-relative paths,
 * 0-based positions, capped lists with totals.
 */
export const lspRouter = t.router({
  ...serverProcedures,
  ...diagnosticsProcedure,
  ...navigationProcedures,
  ...symbolProcedures,
  ...completionProcedures,
  ...editProcedures,
});
