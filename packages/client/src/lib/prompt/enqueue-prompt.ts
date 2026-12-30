/** Strangler shim: canonical implementation (and the one prompt queue)
 * lives in @dockflow/lib/prompt/prompt-store. Import from there in new code. */
export { enqueuePrompt } from '@dockflow/lib/prompt/prompt-store';
