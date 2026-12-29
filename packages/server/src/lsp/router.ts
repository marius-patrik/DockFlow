/**
 * lsp.* — language intelligence for agents, auto-projected as MCP
 * tools (ADR-0028). Same host sessions, buffers and host-access gate
 * as the editor. Results are compact: workspace-relative paths,
 * 0-based positions, capped lists with totals.
 *
 * Migration barrel: implementation lives in ./router/ (one function
 * per file); this path keeps the public import stable.
 */
export { lspRouter } from './router/lsp-router';
