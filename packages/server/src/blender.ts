/** Blender editor scenes + operators (.agents/requirements/blender-editor.md).
 * Operators are the only mutation path and run server-side; every
 * procedure here is auto-exposed as an MCP tool (dockflow_blender_*),
 * so agents get exactly the human's control. */

export { blenderRouter } from './blender/blender-router';
