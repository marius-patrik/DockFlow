import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { IDENTIFIER_RE, type PluginCommand, type PluginParseResult } from './scripting';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

const asString = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);

/**
 * Parse a PCM `metadata.json`. PCM packages carry `identifier`,
 * `name`, `type`, `author`, `license`/`licence` and a `versions`
 * array; Dockflow action commands ride in `dockflow.commands`
 * (name/description/entry/className/showToolbarButton). Invalid
 * packages are reported, never silently accepted.
 */
export function parsePluginMetadata(
  text: string,
  scope: 'project' | 'account',
  root: string,
): PluginParseResult {
  const problems: string[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse kicad plugin metadata',
      error,
      'invalid JSON is reported to the user in the problems list',
    );
    return { plugin: null, problems: ['metadata.json is not valid JSON'] };
  }
  const meta = asRecord(raw);
  const identifier = asString(meta.identifier);
  const name = asString(meta.name);
  const type = asString(meta.type, 'plugin');
  if (!identifier || !IDENTIFIER_RE.test(identifier))
    problems.push(`invalid or missing identifier: ${identifier || '(empty)'}`);
  if (!name) problems.push('missing name');
  if (type !== 'plugin') problems.push(`type is "${type}", not "plugin"`);
  const versions = Array.isArray(meta.versions) ? meta.versions.map(asRecord) : [];
  const latest = versions[versions.length - 1] ?? {};
  const dockflow = asRecord(meta.dockflow);
  const rawCommands = Array.isArray(dockflow.commands) ? dockflow.commands : [];
  const commands: PluginCommand[] = [];
  for (const entry of rawCommands.map(asRecord)) {
    const commandName = asString(entry.name);
    const file = asString(entry.entry, 'main.py');
    if (!commandName) {
      problems.push('a dockflow command is missing its name');
      continue;
    }
    if (file.includes('..') || file.startsWith('/')) {
      problems.push(`command "${commandName}" entry escapes the package: ${file}`);
      continue;
    }
    commands.push({
      name: commandName,
      description: asString(entry.description),
      entry: file,
      className: asString(entry.className) || undefined,
      showToolbarButton: entry.showToolbarButton !== false,
    });
  }
  if (problems.length) return { plugin: null, problems };
  return {
    plugin: {
      identifier,
      name,
      description: asString(meta.description),
      type: 'plugin',
      author: asString(asRecord(meta.author).name, asString(meta.author)),
      licence: asString(meta.licence, asString(meta.license)),
      version: asString(latest.version, asString(meta.version, '0.0.0')),
      kicadVersion: asString(latest.kicad_version, asString(latest.kicadVersion)),
      commands,
      scope,
      root,
    },
    problems,
  };
}
