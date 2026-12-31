/** Strangler shim: canonical implementation (and the one prompt queue)
 * lives in @dockflow/lib (prompt queue; the split copies imported the
 * server video-convert queue, leaking node:* into the client bundle).
 * Import from '@dockflow/lib/prompt/prompt-store' in new code. */
export { resolvePrompt } from '@dockflow/lib/prompt/prompt-store';
