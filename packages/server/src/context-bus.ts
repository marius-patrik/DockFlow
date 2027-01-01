/**
 * Context bus server side (.agents/requirements/context-bus.md §1, §4): validation,
 * @mention hydration, canonical rendering, server-owned capture (diff,
 * file/folder, page text passed through), and the single `context.send`
 * entry dispatching to Assistant / ACP. Agent streaming stays on POST
 * /api/agent; `context.prepare` validates+hydrates+renders for that path.
 */

export { contextItemInput } from './context-bus/context-item-input';
export { contextRouter } from './context-bus/context-router';
