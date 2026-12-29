import { PLUGIN_ID_PATTERN } from './enable-state-types';

/** Whether a value is a well-formed plugin id (a folder name). */
export function isPluginId(value: unknown): value is string {
  return typeof value === 'string' && PLUGIN_ID_PATTERN.test(value);
}
