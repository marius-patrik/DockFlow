import { Context } from 'cordis';
import type { PluginContext } from './types';

/**
 * Create a root plugin context. There are two in the app — one in
 * the client, one in the server — never one across the wire.
 */
export function createPluginContext(): PluginContext {
  return new Context();
}
