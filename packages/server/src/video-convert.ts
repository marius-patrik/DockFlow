/**
 * Video slice 4 (.agents/requirements/video-player.md §9.4): convert / record /
 * stream-out as server jobs. Jobs survive panel close (server state of
 * record, queue of 2 encoder slots, progress + log tail + cancel);
 * they do not survive API restart (in-memory registry — persistence
 * is a later slice, stated in plan status). All procedures host-gated
 * and auto-projected as MCP tools. ffmpeg argv is built only from
 * typed parameters (packages/client/src/lib/video-convert.ts), never shell strings.
 */

/** Split into declaration parts under ./video-convert/ so no single file is a god-file. */
export { handleSoutRequest, videoConvertProcedures } from './video-convert/part-02';
