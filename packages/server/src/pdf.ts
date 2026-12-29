/**
 * PDF panel backend.
 *
 * - `pdfRouter` (tRPC): owner-scoped annotations CRUD, workspace PDF read
 *   (base64 fallback), and upload-to-`uploads/`.
 * - `handlePdfRequest` (plain fetch handler for `packages/server/src/index.ts`):
 *   `GET /api/pdf/file?path=<project-relative>` streams a workspace PDF
 *   with Range support (pdf.js range requests), and
 *   `GET /api/pdf/proxy?url=<http(s) URL>` proxies a remote PDF so the
 *   browser panel handoff is not blocked by CORS. Both require a session.
 *   The client tries these first and falls back to tRPC/direct fetch when
 *   the routes are not wired yet.
 *
 * Path safety is the shared workspace-path guard: requested and
 * symlink-resolved targets are both checked.
 */

export { fetchRemotePdf } from './pdf/fetch-remote-pdf';
export { handlePdfRequest } from './pdf/handle-pdf-request';
export { pdfRouter } from './pdf/pdf-router';
