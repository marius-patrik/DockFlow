/** Strangler shim: canonical implementation (and the one prompt queue)
 * lives in @dockflow/lib/prompt/prompt-store. Import from there in new code. */
export { subscribePrompts } from '@dockflow/lib/prompt/prompt-store';
