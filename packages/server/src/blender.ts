/** Blender editor scenes + operators (.agents/notes/plans/blender-editor.md).
 * Operators are the only mutation path and run server-side; every
 * procedure here is auto-exposed as an MCP tool (dockflow_blender_*),
 * so agents get exactly the human's control. */

/** Split into declaration parts under ./blender/ so no single file is a god-file. */
export { blenderRouter } from './blender/part-02';
