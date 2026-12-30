/**
 * Document panel backend (replaces/merges the PDF tab; pdf annotations
 * stay in packages/server/src/pdf.ts).
 *
 * - `state.*`: per-user document state CRUD (mode, Tiptap JSON, source
 *   text, page setup + comments) — autosave target alongside the
 *   workspace file.
 * - `convert`: pandoc conversion between markdown/html/latex/typst/
 *   docx/odt/plain, plus `to: 'pdf'` (pandoc -> typst -> typst compile).
 * - `compileTypst`: Typst source -> PDF bytes (live preview + export).
 * - `readFile` / `writeFile` / `upload`: workspace document files of any
 *   supported type (text inline, binary base64).
 *
 * - `pdf.*`: pdf-lib operations + pdf.js text extraction, server-side
 *   (packages/server/src/pdf-operations.ts, packages/server/src/pdf-text-extraction.ts).
 * - `typst.*`: Tiptap <-> Typst serialization, server-side
 *   (packages/server/src/tiptap-typst.ts).
 * Contract: .agents/notes/requirements/server-processing-phase-1.md.
 *
 * Path safety is the shared workspace-path guard: requested and
 * symlink-resolved targets are both checked (`.env*`, `.git`,
 * `.postgres-data`, escapes).
 * All procedures require a session.
 */

/** Split into declaration parts under ./shared-parts/ so no single file is a god-file. */
export * from './shared-parts/part-01';
export * from './shared-parts/part-02';
