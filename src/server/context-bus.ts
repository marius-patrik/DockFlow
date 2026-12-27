/**
 * Context bus server side (docs/plans/context-bus.md §1, §4): validation,
 * @mention hydration, canonical rendering, server-owned capture (diff,
 * file/folder, page text passed through), and the single `context.send`
 * entry dispatching to Percy / ACP. Chat streaming stays on POST
 * /api/chat; `context.prepare` validates+hydrates+renders for that path.
 */

export { contextItemInput } from './context-bus/context-item-input';
export { contextRouter } from './context-bus/context-router';
export { prepareContextItems } from './context-bus/prepare-context-items';
