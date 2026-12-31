import { NON_CONSUMPTION_FILES, NON_CONSUMPTION_PREFIXES } from './settings-dead-keys';

export function isNonConsumptionFile(file: string): boolean {
  return (
    NON_CONSUMPTION_FILES.has(file) ||
    NON_CONSUMPTION_PREFIXES.some((prefix) => file.startsWith(prefix))
  );
}
