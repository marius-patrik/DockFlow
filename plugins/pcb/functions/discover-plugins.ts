import { actionPluginClasses } from './action-plugin-classes';
import { parsePluginMetadata } from './parse-plugin-metadata';
import type { DiscoveredPlugin, DiscoveryResult, PluginFile } from './scripting';

/**
 * Discover action plugins in one scope directory listing. A package
 * is a directory containing `metadata.json`; loose `.py` files that
 * define an `ActionPlugin` subclass (KiCad's classic layout) become
 * single-command packages. Project scope shadows account scope for
 * the same identifier when both listings are merged by the caller.
 */
export function discoverPlugins(
  files: PluginFile[],
  scope: 'project' | 'account',
): DiscoveryResult {
  const problems: string[] = [];
  const plugins: DiscoveredPlugin[] = [];
  const byRoot = new Map<string, PluginFile[]>();
  for (const file of files) {
    const clean = file.path.replace(/^\.\//, '');
    const slash = clean.lastIndexOf('/');
    const root = slash >= 0 ? clean.slice(0, slash) : '';
    byRoot.set(root, [...(byRoot.get(root) ?? []), { ...file, path: clean }]);
  }
  const packagedRoots = new Set<string>();
  for (const [root, entries] of byRoot) {
    const metadata = entries.find((file) => file.path === `${root}/metadata.json`);
    if (!metadata) continue;
    packagedRoots.add(root);
    const { plugin, problems: parseProblems } = parsePluginMetadata(metadata.content, scope, root);
    problems.push(...parseProblems.map((p) => `${root}: ${p}`));
    if (!plugin) continue;
    const sources: Record<string, string> = {};
    for (const file of entries) {
      if (file.path.endsWith('.py')) sources[file.path.slice(root.length + 1)] = file.content;
    }
    // Commands without declared entries fall back to ActionPlugin
    // classes found in the package sources.
    if (!plugin.commands.length) {
      for (const [entry, source] of Object.entries(sources)) {
        for (const command of actionPluginClasses(source, entry)) plugin.commands.push(command);
      }
    }
    for (const command of plugin.commands) {
      if (!(command.entry in sources))
        problems.push(`${root}: command "${command.name}" entry ${command.entry} not found`);
    }
    plugins.push({ ...plugin, sources });
  }
  // Loose classic action plugins outside any package.
  for (const file of files) {
    const clean = file.path.replace(/^\.\//, '');
    if (!clean.endsWith('.py')) continue;
    const slash = clean.lastIndexOf('/');
    const root = slash >= 0 ? clean.slice(0, slash) : '';
    if (packagedRoots.has(root)) continue;
    const classes = actionPluginClasses(file.content, clean.slice(slash + 1));
    if (!classes.length) continue;
    const stem = clean.slice(slash + 1, -3);
    plugins.push({
      identifier: `local.${stem.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: classes[0]?.name ?? stem,
      description: classes[0]?.description ?? '',
      type: 'plugin',
      author: '',
      licence: '',
      version: '0.0.0',
      kicadVersion: '',
      commands: classes,
      scope,
      root,
      sources: { [clean.slice(slash + 1)]: file.content },
    });
  }
  return { plugins, problems };
}
