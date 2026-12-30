/**
 * VS Code built-in extensions set, contract half (parity §14, PLAN
 * row 49): the catalogue of extensions that ship with the product —
 * language basics, language features, themes, git/SCM, debug
 * adapters, markdown, JSON and the other bundled equivalents — plus
 * the pure rules an Extensions view applies to them: `@builtin`
 * querying, per-language provider resolution, coverage audit, and
 * enable/disable planning. Pure, shared client/server; shipping and
 * rendering each equivalent remains.
 *
 * Built-ins are not marketplace installs: they cannot be uninstalled
 * or updated individually (they update with the product), and a
 * foundational few cannot be disabled. Every refusal is named, never
 * a silent no-op; unknown or duplicate ids in persisted state are
 * reported by name and excluded, never silently accepted.
 */

export type BuiltinExtensionCategory =
  | 'language-basics'
  | 'language-features'
  | 'themes'
  | 'git'
  | 'debug-adapters'
  | 'markdown'
  | 'json'
  | 'notebooks'
  | 'productivity';

export type BuiltinContributionKind =
  | 'languages'
  | 'grammars'
  | 'snippets'
  | 'themes'
  | 'iconThemes'
  | 'commands'
  | 'views'
  | 'debuggers'
  | 'formatters'
  | 'linters'
  | 'authentication'
  | 'notebookRenderers';

export interface BuiltinExtension {
  /** `publisher.name`; built-ins publish as `vscode` or `ms-vscode`. */
  id: string;
  displayName: string;
  category: BuiltinExtensionCategory;
  description: string;
  /** Language ids this extension provides basics/features for. */
  languages: string[];
  contributes: BuiltinContributionKind[];
  /** False for foundational extensions the shell cannot run without. */
  canDisable: boolean;
  defaultEnabled: boolean;
}

export interface BuiltinExtensionIssue {
  code:
    | 'invalid-extension-id'
    | 'non-builtin-publisher'
    | 'duplicate-extension-id'
    | 'missing-category'
    | 'language-basics-without-language'
    | 'duplicate-language-basics'
    | 'themes-without-theme-contribution'
    | 'debug-adapter-without-debugger'
    | 'unknown-builtin-id'
    | 'duplicate-disabled-id'
    | 'not-disableable'
    | 'builtin-not-uninstallable'
    | 'builtin-updates-with-product';
  message: string;
  detail?: string | undefined;
}

export interface BuiltinExtensionRow extends BuiltinExtension {
  state: 'enabled' | 'disabled';
  /** Built-ins ship with the product; there is no uninstall. */
  canUninstall: false;
  badge: 'Built-in';
}

const EXTENSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*\.[A-Za-z0-9][A-Za-z0-9_-]*$/;
const BUILTIN_PUBLISHERS = new Set(['vscode', 'ms-vscode']);

/** Categories §14 names; the catalogue must cover every one. */
export const REQUIRED_BUILTIN_CATEGORIES: BuiltinExtensionCategory[] = [
  'language-basics',
  'themes',
  'git',
  'debug-adapters',
  'markdown',
  'json',
];

function basics(id: string, displayName: string, languages: string[]): BuiltinExtension {
  return {
    id: `vscode.${id}`,
    displayName,
    category: 'language-basics',
    description: `Syntax highlighting and language configuration for ${displayName}.`,
    languages,
    contributes: ['languages', 'grammars', 'snippets'],
    canDisable: true,
    defaultEnabled: true,
  };
}

function features(
  id: string,
  displayName: string,
  languages: string[],
  category: BuiltinExtensionCategory = 'language-features',
): BuiltinExtension {
  return {
    id: `vscode.${id}`,
    displayName,
    category,
    description: `Language features (completion, hover, diagnostics, formatting) for ${displayName}.`,
    languages,
    contributes: ['languages', 'commands', 'formatters', 'linters'],
    canDisable: true,
    defaultEnabled: true,
  };
}

function theme(id: string, displayName: string, canDisable = true): BuiltinExtension {
  return {
    id: `vscode.${id}`,
    displayName,
    category: 'themes',
    description: `${displayName} colour theme.`,
    languages: [],
    contributes: ['themes'],
    canDisable,
    defaultEnabled: true,
  };
}

/**
 * The bundled set. Ids follow the upstream built-in naming so an
 * imported VS Code profile's disabled-builtins list resolves here.
 */
export const BUILTIN_EXTENSIONS: BuiltinExtension[] = [
  // Language basics (grammar + language configuration + snippets).
  basics('bat', 'Batch', ['bat']),
  basics('clojure', 'Clojure', ['clojure']),
  basics('coffeescript', 'CoffeeScript', ['coffeescript']),
  basics('cpp', 'C++', ['c', 'cpp', 'cuda-cpp']),
  basics('csharp', 'C#', ['csharp']),
  basics('css', 'CSS', ['css']),
  basics('dart', 'Dart', ['dart']),
  basics('docker', 'Docker', ['dockerfile']),
  basics('fsharp', 'F#', ['fsharp']),
  basics('go', 'Go', ['go']),
  basics('groovy', 'Groovy', ['groovy']),
  basics('handlebars', 'Handlebars', ['handlebars']),
  basics('hlsl', 'HLSL', ['hlsl']),
  basics('html', 'HTML', ['html']),
  basics('ini', 'INI', ['ini', 'properties']),
  basics('java', 'Java', ['java']),
  basics('javascript', 'JavaScript', ['javascript', 'javascriptreact']),
  basics('julia', 'Julia', ['julia']),
  basics('latex', 'LaTeX', ['latex', 'tex', 'bibtex']),
  basics('less', 'Less', ['less']),
  basics('log', 'Log', ['log']),
  basics('lua', 'Lua', ['lua']),
  basics('make', 'Makefile', ['makefile']),
  basics('markdown-basics', 'Markdown Basics', ['markdown']),
  basics('objective-c', 'Objective-C', ['objective-c', 'objective-cpp']),
  basics('perl', 'Perl', ['perl', 'perl6']),
  basics('php', 'PHP', ['php']),
  basics('powershell', 'PowerShell', ['powershell']),
  basics('pug', 'Pug', ['jade', 'pug']),
  basics('python', 'Python', ['python']),
  basics('r', 'R', ['r']),
  basics('razor', 'Razor', ['aspnetcorerazor']),
  basics('restructuredtext', 'reStructuredText', ['restructuredtext']),
  basics('ruby', 'Ruby', ['ruby']),
  basics('rust', 'Rust', ['rust']),
  basics('scss', 'SCSS', ['scss']),
  basics('shaderlab', 'ShaderLab', ['shaderlab']),
  basics('shellscript', 'Shell Script', ['shellscript']),
  basics('sql', 'SQL', ['sql']),
  basics('swift', 'Swift', ['swift']),
  basics('typescript-basics', 'TypeScript Basics', ['typescript', 'typescriptreact', 'tsx']),
  basics('vb', 'Visual Basic', ['vb']),
  basics('xml', 'XML', ['xml', 'xsl']),
  basics('yaml', 'YAML', ['yaml']),
  // Language features.
  features('typescript-language-features', 'TypeScript and JavaScript Language Features', [
    'typescript',
    'typescriptreact',
    'javascript',
    'javascriptreact',
  ]),
  features('html-language-features', 'HTML Language Features', ['html']),
  features('css-language-features', 'CSS Language Features', ['css', 'scss', 'less']),
  features('php-language-features', 'PHP Language Features', ['php']),
  features('emmet', 'Emmet', ['html', 'css', 'scss', 'less', 'javascriptreact', 'typescriptreact']),
  // JSON and markdown are named separately in §14.
  features('json-language-features', 'JSON Language Features', ['json', 'jsonc'], 'json'),
  basics('json', 'JSON Basics', ['json', 'jsonc']),
  {
    ...features(
      'markdown-language-features',
      'Markdown Language Features',
      ['markdown'],
      'markdown',
    ),
    contributes: ['languages', 'commands', 'formatters'],
  },
  {
    id: 'vscode.markdown-math',
    displayName: 'Markdown Math',
    category: 'markdown',
    description: 'Math rendering in the markdown preview.',
    languages: ['markdown'],
    contributes: ['commands'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.mermaid-markdown-features',
    displayName: 'Mermaid Markdown Features',
    category: 'markdown',
    description: 'Mermaid diagram rendering in the markdown preview.',
    languages: ['markdown'],
    contributes: ['commands'],
    canDisable: true,
    defaultEnabled: true,
  },
  // Themes and icon themes.
  {
    ...theme('theme-defaults', 'Default Themes', false),
    description: 'The default colour themes the shell starts with.',
  },
  theme('theme-abyss', 'Abyss Theme'),
  theme('theme-kimbie-dark', 'Kimbie Dark Theme'),
  theme('theme-monokai', 'Monokai Theme'),
  theme('theme-monokai-dimmed', 'Monokai Dimmed Theme'),
  theme('theme-quietlight', 'Quiet Light Theme'),
  theme('theme-red', 'Red Theme'),
  theme('theme-solarized-dark', 'Solarized Dark Theme'),
  theme('theme-solarized-light', 'Solarized Light Theme'),
  theme('theme-tomorrow-night-blue', 'Tomorrow Night Blue Theme'),
  {
    id: 'vscode.theme-seti',
    displayName: 'Seti-Material Theme',
    category: 'themes',
    description: 'Seti file icon theme.',
    languages: [],
    contributes: ['iconThemes'],
    canDisable: true,
    defaultEnabled: true,
  },
  // Git / SCM and authentication.
  {
    id: 'vscode.git',
    displayName: 'Git',
    category: 'git',
    description: 'Git source control integration.',
    languages: [],
    contributes: ['commands', 'views'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.git-base',
    displayName: 'Git Base',
    category: 'git',
    description: 'Shared git plumbing other built-ins build on.',
    languages: [],
    contributes: ['commands'],
    canDisable: false,
    defaultEnabled: true,
  },
  {
    id: 'vscode.github',
    displayName: 'GitHub',
    category: 'git',
    description: 'GitHub pull requests and issues integration.',
    languages: [],
    contributes: ['commands', 'views'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.github-authentication',
    displayName: 'GitHub Authentication',
    category: 'git',
    description: 'Sign in with GitHub.',
    languages: [],
    contributes: ['authentication'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.microsoft-authentication',
    displayName: 'Microsoft Authentication',
    category: 'productivity',
    description: 'Sign in with Microsoft.',
    languages: [],
    contributes: ['authentication'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.merge-conflict',
    displayName: 'Merge Conflict',
    category: 'git',
    description: 'Inline merge-conflict resolution.',
    languages: [],
    contributes: ['commands'],
    canDisable: true,
    defaultEnabled: true,
  },
  // Debug adapters.
  {
    id: 'ms-vscode.js-debug',
    displayName: 'JavaScript Debugger',
    category: 'debug-adapters',
    description: 'Debug Node.js and browser JavaScript/TypeScript.',
    languages: ['javascript', 'typescript'],
    contributes: ['debuggers', 'commands'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.debug-auto-launch',
    displayName: 'Debug Auto Launch',
    category: 'debug-adapters',
    description: 'Automatically attach the debugger to Node.js processes.',
    languages: ['javascript', 'typescript'],
    contributes: ['debuggers'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.debug-server-ready',
    displayName: 'Debug Server Ready',
    category: 'debug-adapters',
    description: 'Open the browser when a debugged server reports ready.',
    languages: [],
    contributes: ['debuggers'],
    canDisable: true,
    defaultEnabled: true,
  },
  // Notebooks and productivity.
  {
    id: 'vscode.ipynb',
    displayName: 'Jupyter Notebook',
    category: 'notebooks',
    description: 'Notebook editor for .ipynb files.',
    languages: ['python'],
    contributes: ['commands', 'views'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.notebook-renderers',
    displayName: 'Notebook Renderers',
    category: 'notebooks',
    description: 'Renderers for notebook cell outputs.',
    languages: [],
    contributes: ['notebookRenderers'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.configuration-editing',
    displayName: 'Configuration Editing',
    category: 'productivity',
    description: 'Editing support for settings and launch configuration files.',
    languages: ['jsonc'],
    contributes: ['languages', 'commands'],
    canDisable: false,
    defaultEnabled: true,
  },
  {
    id: 'vscode.extension-editing',
    displayName: 'Extension Editing',
    category: 'productivity',
    description: 'Editing support for extension manifests.',
    languages: ['json'],
    contributes: ['languages', 'commands'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.npm',
    displayName: 'npm',
    category: 'productivity',
    description: 'npm scripts explorer and task detection.',
    languages: ['json'],
    contributes: ['commands', 'views'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.references-view',
    displayName: 'References View',
    category: 'productivity',
    description: 'References and call-hierarchy views.',
    languages: [],
    contributes: ['views', 'commands'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.search-result',
    displayName: 'Search Result',
    category: 'productivity',
    description: 'Syntax highlighting for search-result editors.',
    languages: ['search-result'],
    contributes: ['languages', 'grammars'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.simple-browser',
    displayName: 'Simple Browser',
    category: 'productivity',
    description: 'Preview web content inside the editor.',
    languages: [],
    contributes: ['commands', 'views'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.terminal-suggest',
    displayName: 'Terminal Suggest',
    category: 'productivity',
    description: 'Shell completion suggestions in the terminal.',
    languages: ['shellscript'],
    contributes: ['commands'],
    canDisable: true,
    defaultEnabled: true,
  },
  {
    id: 'vscode.tunnel-forwarding',
    displayName: 'Tunnel Forwarding',
    category: 'productivity',
    description: 'Forward ports from a remote workspace.',
    languages: [],
    contributes: ['commands', 'views'],
    canDisable: true,
    defaultEnabled: true,
  },
];

/** A defensive copy; callers never mutate the catalogue. */
export function listBuiltinExtensions(): BuiltinExtension[] {
  return BUILTIN_EXTENSIONS.map((entry) => ({
    ...entry,
    languages: [...entry.languages],
    contributes: [...entry.contributes],
  })).sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Catalogue self-audit: malformed/foreign ids, duplicates, a missing
 * §14 category, basics claiming no language or two basics claiming
 * the same language, and category/contribution mismatches are each
 * named. The shipped catalogue must audit clean.
 */
export function validateBuiltinCatalogue(
  entries: BuiltinExtension[] = BUILTIN_EXTENSIONS,
): BuiltinExtensionIssue[] {
  const issues: BuiltinExtensionIssue[] = [];
  const seen = new Set<string>();
  const basicsByLanguage = new Map<string, string>();
  for (const entry of entries) {
    if (!EXTENSION_ID.test(entry.id)) {
      issues.push({
        code: 'invalid-extension-id',
        message: `Built-in id "${entry.id}" is not publisher.name.`,
        detail: entry.id,
      });
      continue;
    }
    const publisher = entry.id.split('.')[0] ?? '';
    if (!BUILTIN_PUBLISHERS.has(publisher)) {
      issues.push({
        code: 'non-builtin-publisher',
        message: `"${entry.id}" is not published by a built-in publisher.`,
        detail: entry.id,
      });
    }
    if (seen.has(entry.id)) {
      issues.push({
        code: 'duplicate-extension-id',
        message: `Built-in "${entry.id}" appears more than once.`,
        detail: entry.id,
      });
    }
    seen.add(entry.id);
    if (entry.category === 'language-basics') {
      if (entry.languages.length === 0) {
        issues.push({
          code: 'language-basics-without-language',
          message: `Language basics "${entry.id}" claims no language.`,
          detail: entry.id,
        });
      }
      for (const language of entry.languages) {
        const owner = basicsByLanguage.get(language);
        if (owner && owner !== entry.id) {
          issues.push({
            code: 'duplicate-language-basics',
            message: `Language "${language}" has two basics providers: ${owner} and ${entry.id}.`,
            detail: language,
          });
        } else {
          basicsByLanguage.set(language, entry.id);
        }
      }
    }
    if (
      entry.category === 'themes' &&
      !entry.contributes.includes('themes') &&
      !entry.contributes.includes('iconThemes')
    ) {
      issues.push({
        code: 'themes-without-theme-contribution',
        message: `Theme built-in "${entry.id}" contributes no theme.`,
        detail: entry.id,
      });
    }
    if (entry.category === 'debug-adapters' && !entry.contributes.includes('debuggers')) {
      issues.push({
        code: 'debug-adapter-without-debugger',
        message: `Debug built-in "${entry.id}" contributes no debugger.`,
        detail: entry.id,
      });
    }
  }
  for (const category of REQUIRED_BUILTIN_CATEGORIES) {
    if (!entries.some((entry) => entry.category === category)) {
      issues.push({
        code: 'missing-category',
        message: `No built-in covers the "${category}" category.`,
        detail: category,
      });
    }
  }
  return issues;
}

/**
 * Resolve persisted disabled-builtin ids against the catalogue:
 * unknown and duplicate ids are named and excluded, a
 * non-disableable id is named and stays enabled.
 */
export function resolveDisabledBuiltins(disabledIds: string[] = []): {
  disabled: string[];
  issues: BuiltinExtensionIssue[];
} {
  const issues: BuiltinExtensionIssue[] = [];
  const byId = new Map(BUILTIN_EXTENSIONS.map((entry) => [entry.id, entry]));
  const disabled: string[] = [];
  const seen = new Set<string>();
  for (const id of disabledIds) {
    if (seen.has(id)) {
      issues.push({
        code: 'duplicate-disabled-id',
        message: `Disabled built-in "${id}" is listed more than once.`,
        detail: id,
      });
      continue;
    }
    seen.add(id);
    const entry = byId.get(id);
    if (!entry) {
      issues.push({
        code: 'unknown-builtin-id',
        message: `"${id}" is not a built-in extension.`,
        detail: id,
      });
      continue;
    }
    if (!entry.canDisable) {
      issues.push({
        code: 'not-disableable',
        message: `Built-in "${id}" cannot be disabled.`,
        detail: id,
      });
      continue;
    }
    disabled.push(id);
  }
  return { disabled: disabled.sort(), issues };
}

export interface BuiltinQuery {
  /** Free text over id, display name and description; `@builtin` is the section itself. */
  text?: string | undefined;
  category?: BuiltinExtensionCategory | undefined;
  language?: string | undefined;
  state?: 'enabled' | 'disabled' | undefined;
  disabledIds?: string[] | undefined;
}

/** The `@builtin` section rows: filtered, state-resolved, id-sorted. */
export function queryBuiltinExtensions(query: BuiltinQuery = {}): {
  rows: BuiltinExtensionRow[];
  issues: BuiltinExtensionIssue[];
} {
  const { disabled, issues } = resolveDisabledBuiltins(query.disabledIds ?? []);
  const disabledSet = new Set(disabled);
  const text = (query.text ?? '')
    .replace(/@builtin\b/gi, '')
    .trim()
    .toLowerCase();
  const rows = listBuiltinExtensions()
    .map(
      (entry): BuiltinExtensionRow => ({
        ...entry,
        state: disabledSet.has(entry.id) ? 'disabled' : 'enabled',
        canUninstall: false,
        badge: 'Built-in',
      }),
    )
    .filter((row) => !query.category || row.category === query.category)
    .filter((row) => !query.language || row.languages.includes(query.language))
    .filter((row) => !query.state || row.state === query.state)
    .filter(
      (row) =>
        !text ||
        row.id.toLowerCase().includes(text) ||
        row.displayName.toLowerCase().includes(text) ||
        row.description.toLowerCase().includes(text),
    );
  return { rows, issues };
}

/** Basics + feature providers that light up for one language id. */
export function resolveBuiltinsForLanguage(
  language: string,
  disabledIds: string[] = [],
): {
  basics: BuiltinExtensionRow[];
  features: BuiltinExtensionRow[];
  issues: BuiltinExtensionIssue[];
} {
  const { rows, issues } = queryBuiltinExtensions({ language, disabledIds });
  return {
    basics: rows.filter((row) => row.category === 'language-basics' || row.id === 'vscode.json'),
    features: rows.filter(
      (row) =>
        row.category === 'language-features' ||
        row.category === 'markdown' ||
        row.id === 'vscode.json-language-features',
    ),
    issues,
  };
}

export type BuiltinAction = 'enable' | 'disable' | 'uninstall' | 'update';

/**
 * Plan one action on a built-in. Uninstall and individual update are
 * always refused by name; disable is refused for foundational
 * built-ins; enable/disable return the next persisted disabled set.
 */
export function planBuiltinExtensionAction(
  id: string,
  action: BuiltinAction,
  disabledIds: string[] = [],
): { ok: boolean; disabledIds: string[]; issues: BuiltinExtensionIssue[] } {
  const { disabled, issues } = resolveDisabledBuiltins(disabledIds);
  const entry = BUILTIN_EXTENSIONS.find((candidate) => candidate.id === id);
  if (!entry) {
    return {
      ok: false,
      disabledIds: disabled,
      issues: [
        ...issues,
        { code: 'unknown-builtin-id', message: `"${id}" is not a built-in extension.`, detail: id },
      ],
    };
  }
  if (action === 'uninstall') {
    return {
      ok: false,
      disabledIds: disabled,
      issues: [
        ...issues,
        {
          code: 'builtin-not-uninstallable',
          message: `Built-in "${id}" ships with the product and cannot be uninstalled; disable it instead.`,
          detail: id,
        },
      ],
    };
  }
  if (action === 'update') {
    return {
      ok: false,
      disabledIds: disabled,
      issues: [
        ...issues,
        {
          code: 'builtin-updates-with-product',
          message: `Built-in "${id}" updates with the product, not individually.`,
          detail: id,
        },
      ],
    };
  }
  if (action === 'disable' && !entry.canDisable) {
    return {
      ok: false,
      disabledIds: disabled,
      issues: [
        ...issues,
        { code: 'not-disableable', message: `Built-in "${id}" cannot be disabled.`, detail: id },
      ],
    };
  }
  const next = new Set(disabled);
  if (action === 'disable') next.add(id);
  else next.delete(id);
  return { ok: true, disabledIds: [...next].sort(), issues };
}

/** Coverage of the §14 categories and any languages the caller requires. */
export function auditBuiltinCoverage(requiredLanguages: string[] = []): {
  categories: Record<string, number>;
  missingCategories: BuiltinExtensionCategory[];
  missingLanguages: string[];
  total: number;
} {
  const categories: Record<string, number> = {};
  for (const entry of BUILTIN_EXTENSIONS) {
    categories[entry.category] = (categories[entry.category] ?? 0) + 1;
  }
  const covered = new Set(BUILTIN_EXTENSIONS.flatMap((entry) => entry.languages));
  return {
    categories,
    missingCategories: REQUIRED_BUILTIN_CATEGORIES.filter((category) => !categories[category]),
    missingLanguages: requiredLanguages.filter((language) => !covered.has(language)).sort(),
    total: BUILTIN_EXTENSIONS.length,
  };
}

export interface BuiltinExtensionsSurfaceInput {
  query?: BuiltinQuery | undefined;
  actions?: { id: string; action: BuiltinAction }[] | undefined;
  requiredLanguages?: string[] | undefined;
}

/** One surface plan for the Extensions view `@builtin` section. */
export function planBuiltinExtensionsSurface(input: BuiltinExtensionsSurfaceInput = {}) {
  const catalogueIssues = validateBuiltinCatalogue();
  const { rows, issues: queryIssues } = queryBuiltinExtensions(input.query ?? {});
  const disabledIds = input.query?.disabledIds ?? [];
  const actionPlans = (input.actions ?? []).map((request) => ({
    ...request,
    ...planBuiltinExtensionAction(request.id, request.action, disabledIds),
  }));
  return {
    rows,
    coverage: auditBuiltinCoverage(input.requiredLanguages ?? []),
    actionPlans,
    issues: [...catalogueIssues, ...queryIssues],
  };
}
