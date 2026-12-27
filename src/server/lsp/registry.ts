/**
 * Declarative language-server registry (docs/plans/lsp.md). Entries are
 * data: adding a server is a registry row, never a new code path
 * through the host. Slice 3 ships the tier-1 breadth: command
 * candidates resolved workspace-local -> managed install -> bundled ->
 * PATH (resolve-server-command.ts), plus pinned managed-install
 * recipes (install-server.ts) that run only on explicit action.
 */

export interface ServerCommandCandidate {
  /** Executable name looked up in workspace/managed/bundled/PATH. */
  bin: string;
  args: string[];
}

export type ServerInstallRecipe =
  | {
      kind: 'npm';
      /** Package installed (exact pin) into the managed directory. */
      package: string;
      version: string;
    }
  | {
      kind: 'hint';
      /** How the user installs it on the host; Dockflow never runs this. */
      hint: string;
    };

export interface LanguageServerDefinition {
  id: string;
  label: string;
  /** LSP languageIds this server serves. */
  languages: string[];
  /** Workspace files that mark a root for this server. */
  rootMarkers: string[];
  /** Diagnostics arrive by pull (textDocument/diagnostic), push, or both. */
  diagnostics: 'push' | 'pull' | 'both';
  /**
   * Selection order when several servers serve one language (lower
   * wins among resolvable servers): TypeScript owns TS/JS, Pyright
   * owns Python; Biome/ESLint/Tailwind/Ruff are secondaries reached
   * by explicit server id until multi-server sessions land.
   */
  priority: number;
  /** Command candidates; empty for TypeScript (project-compiler logic). */
  commands: ServerCommandCandidate[];
  install: ServerInstallRecipe | null;
  /** initializationOptions sent verbatim at initialize. */
  initializationOptions?: Record<string, unknown>;
}

const EXTRACTED = '4.10.0';
const extracted = {
  kind: 'npm',
  package: 'vscode-langservers-extracted',
  version: EXTRACTED,
} as const;

export const LANGUAGE_SERVERS: LanguageServerDefinition[] = [
  {
    id: 'typescript',
    label: 'TypeScript',
    languages: ['typescript', 'typescriptreact', 'javascript', 'javascriptreact'],
    rootMarkers: ['tsconfig.json', 'jsconfig.json', 'package.json'],
    diagnostics: 'both',
    priority: 10,
    commands: [],
    install: null,
  },
  {
    id: 'biome',
    label: 'Biome',
    languages: [
      'javascript',
      'javascriptreact',
      'typescript',
      'typescriptreact',
      'json',
      'jsonc',
      'css',
    ],
    rootMarkers: ['biome.json', 'biome.jsonc', 'package.json'],
    diagnostics: 'push',
    priority: 40,
    commands: [{ bin: 'biome', args: ['lsp-proxy'] }],
    install: { kind: 'npm', package: '@biomejs/biome', version: '2.6.12' },
  },
  {
    id: 'eslint',
    label: 'ESLint',
    languages: ['javascript', 'javascriptreact', 'typescript', 'typescriptreact'],
    rootMarkers: ['eslint.config.js', 'eslint.config.mjs', '.eslintrc.json', 'package.json'],
    diagnostics: 'push',
    priority: 50,
    commands: [{ bin: 'vscode-eslint-language-server', args: ['--stdio'] }],
    install: extracted,
  },
  {
    id: 'json',
    label: 'JSON',
    languages: ['json', 'jsonc'],
    rootMarkers: ['package.json'],
    diagnostics: 'push',
    priority: 20,
    commands: [{ bin: 'vscode-json-language-server', args: ['--stdio'] }],
    install: extracted,
  },
  {
    id: 'html',
    label: 'HTML',
    languages: ['html'],
    rootMarkers: ['package.json'],
    diagnostics: 'push',
    priority: 20,
    commands: [{ bin: 'vscode-html-language-server', args: ['--stdio'] }],
    install: extracted,
  },
  {
    id: 'css',
    label: 'CSS',
    languages: ['css', 'scss', 'less'],
    rootMarkers: ['package.json'],
    diagnostics: 'push',
    priority: 20,
    commands: [{ bin: 'vscode-css-language-server', args: ['--stdio'] }],
    install: extracted,
  },
  {
    id: 'tailwindcss',
    label: 'Tailwind CSS',
    languages: ['css', 'html', 'javascriptreact', 'typescriptreact'],
    rootMarkers: ['tailwind.config.js', 'tailwind.config.ts', 'package.json'],
    diagnostics: 'push',
    priority: 60,
    commands: [{ bin: 'tailwindcss-language-server', args: ['--stdio'] }],
    install: { kind: 'npm', package: '@tailwindcss/language-server', version: '0.14.29' },
  },
  {
    id: 'pyright',
    label: 'Pyright',
    languages: ['python'],
    rootMarkers: ['pyproject.toml', 'pyrightconfig.json', 'setup.py', 'requirements.txt'],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'pyright-langserver', args: ['--stdio'] }],
    install: { kind: 'npm', package: 'pyright', version: '1.1.408' },
  },
  {
    id: 'ruff',
    label: 'Ruff',
    languages: ['python'],
    rootMarkers: ['pyproject.toml', 'ruff.toml', '.ruff.toml'],
    diagnostics: 'push',
    priority: 30,
    commands: [{ bin: 'ruff', args: ['server'] }],
    install: {
      kind: 'hint',
      hint: 'Install Ruff on the host (pipx install ruff / uv tool install ruff); a workspace .venv/bin/ruff is picked up automatically.',
    },
  },
  {
    id: 'rust-analyzer',
    label: 'rust-analyzer',
    languages: ['rust'],
    rootMarkers: ['Cargo.toml', 'rust-project.json'],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'rust-analyzer', args: [] }],
    install: { kind: 'hint', hint: 'Install with rustup: rustup component add rust-analyzer.' },
  },
  {
    id: 'gopls',
    label: 'gopls',
    languages: ['go'],
    rootMarkers: ['go.mod', 'go.work'],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'gopls', args: ['serve'] }],
    install: { kind: 'hint', hint: 'Install with Go: go install golang.org/x/tools/gopls@latest.' },
  },
  {
    id: 'clangd',
    label: 'clangd',
    languages: ['c', 'cpp', 'objective-c', 'objective-cpp'],
    rootMarkers: ['compile_commands.json', '.clangd', 'CMakeLists.txt'],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'clangd', args: [] }],
    install: {
      kind: 'hint',
      hint: 'Install clangd from your OS package manager or LLVM releases.',
    },
  },
  {
    id: 'yaml',
    label: 'YAML',
    languages: ['yaml'],
    rootMarkers: ['package.json'],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'yaml-language-server', args: ['--stdio'] }],
    install: { kind: 'npm', package: 'yaml-language-server', version: '1.18.0' },
  },
  {
    id: 'taplo',
    label: 'Taplo (TOML)',
    languages: ['toml'],
    rootMarkers: ['taplo.toml', '.taplo.toml', 'Cargo.toml', 'pyproject.toml'],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'taplo', args: ['lsp', 'stdio'] }],
    install: { kind: 'npm', package: '@taplo/cli', version: '0.7.0' },
  },
  {
    id: 'bash',
    label: 'Bash',
    languages: ['shellscript'],
    rootMarkers: [],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'bash-language-server', args: ['start'] }],
    install: { kind: 'npm', package: 'bash-language-server', version: '5.6.0' },
  },
  {
    id: 'marksman',
    label: 'Marksman (Markdown)',
    languages: ['markdown'],
    rootMarkers: ['.marksman.toml'],
    diagnostics: 'push',
    priority: 10,
    commands: [{ bin: 'marksman', args: ['server'] }],
    install: {
      kind: 'hint',
      hint: 'Install Marksman from github.com/artempyanykh/marksman releases or your package manager.',
    },
  },
];

export function languageServerById(id: string): LanguageServerDefinition | null {
  return LANGUAGE_SERVERS.find((entry) => entry.id === id) ?? null;
}

/** Every server serving a language, best priority first. */
export function languageServersForLanguage(languageId: string): LanguageServerDefinition[] {
  return LANGUAGE_SERVERS.filter((entry) => entry.languages.includes(languageId)).sort(
    (a, b) => a.priority - b.priority,
  );
}

export function languageServerForLanguage(languageId: string): LanguageServerDefinition | null {
  return languageServersForLanguage(languageId)[0] ?? null;
}
