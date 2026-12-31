import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { CadAddIn } from './cad-types';
import { CAD_COMMANDS } from './customisation';
import { normalizeAddIn } from './normalize-add-in';

/** Validate an add-in manifest (JSON text) before registration. */
export function parseAddInManifest(text: string): { addIn: CadAddIn | null; errors: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse add-in manifest',
      error,
      'a non-JSON manifest is reported to the caller as an error entry',
    );
    return { addIn: null, errors: ['manifest is not valid JSON'] };
  }
  const manifest = parsed as Partial<CadAddIn>;
  const errors: string[] = [];
  if (!manifest.id) errors.push('manifest.id is required');
  if (!manifest.name) errors.push('manifest.name is required');
  if (!Array.isArray(manifest.commands) || manifest.commands.length === 0)
    errors.push('manifest.commands must list at least one command');
  for (const command of manifest.commands ?? []) {
    if (!command.id || !command.label) errors.push('every command needs id and label');
    if (CAD_COMMANDS.some((c) => c.id === command.id))
      errors.push(`command ${command.id} collides with a built-in command`);
  }
  if (errors.length) return { addIn: null, errors };
  return {
    addIn: normalizeAddIn({
      id: manifest.id ?? '',
      name: manifest.name ?? '',
      version: manifest.version ?? '0.1.0',
      description: manifest.description ?? '',
      commands: manifest.commands ?? [],
      enabled: true,
    }),
    errors: [],
  };
}
