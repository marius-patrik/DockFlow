/**
 * VS Code extension webview panels framework, contract half (parity
 * §14, PLAN row 49): the pure rules a webview panel lives under —
 * panel options validation, theme variables/classes, the CSP a
 * webview document must carry, local-resource resolution confined to
 * declared roots, the host↔webview message shape, and serializer
 * restore planning. Pure, shared client/server; actually hosting an
 * extension's webview document in a sandboxed frame remains.
 *
 * Fail-closed with named issues: an invalid viewType, a resource path
 * escaping its roots, a script-enabled document with no nonce, or a
 * restore for an unregistered serializer is reported by name, never
 * silently accepted or dropped.
 */

import { VSCODE_COLOR_MAP } from './vscode-color-map';

/** `vscode.ColorThemeKind` as the webview body class names it. */
export type WebviewThemeKind = 'light' | 'dark' | 'high-contrast' | 'high-contrast-light';

export interface WebviewIssue {
  code:
    | 'invalid-view-type'
    | 'missing-title'
    | 'relative-resource-root'
    | 'resource-root-traversal'
    | 'invalid-port-mapping'
    | 'duplicate-webview-port'
    | 'invalid-command-uri-allowlist'
    | 'scripts-without-nonce'
    | 'invalid-nonce'
    | 'resource-escapes-roots'
    | 'invalid-resource-path'
    | 'invalid-message'
    | 'message-too-large'
    | 'command-not-allowed'
    | 'duplicate-serializer'
    | 'unregistered-serializer'
    | 'missing-theme-var';
  message: string;
  detail?: string | undefined;
}

export interface WebviewPanelOptions {
  viewType: string;
  title: string;
  enableScripts?: boolean | undefined;
  retainContextWhenHidden?: boolean | undefined;
  localResourceRoots?: string[] | undefined;
  portMapping?: { webviewPort: number; extensionHostPort: number }[] | undefined;
  /** `true` allows every command URI; a list allows only those ids. */
  enableCommandUris?: boolean | string[] | undefined;
  enableFindWidget?: boolean | undefined;
}

/** VS Code command ids: dotted segments of word chars, `-` and `_`. */
const COMMAND_ID = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/;
/** A viewType is one identifier-like token, optionally dotted. */
const VIEW_TYPE = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/;

function isAbsoluteRoot(root: string): boolean {
  return root.startsWith('/') || /^[A-Za-z]:[\\/]/.test(root);
}

/** Validate panel options the way `createWebviewPanel` constrains them. */
export function validateWebviewPanelOptions(options: WebviewPanelOptions): WebviewIssue[] {
  const issues: WebviewIssue[] = [];
  if (!VIEW_TYPE.test(options.viewType)) {
    issues.push({
      code: 'invalid-view-type',
      message: `viewType must be a dotted identifier, got: ${options.viewType || '(empty)'}`,
      detail: options.viewType,
    });
  }
  if (!options.title.trim()) {
    issues.push({ code: 'missing-title', message: 'Webview panel title must not be empty' });
  }
  for (const root of options.localResourceRoots ?? []) {
    if (!isAbsoluteRoot(root)) {
      issues.push({
        code: 'relative-resource-root',
        message: `localResourceRoots must be absolute paths: ${root}`,
        detail: root,
      });
    } else if (root.split(/[\\/]/).includes('..')) {
      issues.push({
        code: 'resource-root-traversal',
        message: `localResourceRoots must not contain .. segments: ${root}`,
        detail: root,
      });
    }
  }
  const seenPorts = new Set<number>();
  for (const mapping of options.portMapping ?? []) {
    for (const port of [mapping.webviewPort, mapping.extensionHostPort]) {
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        issues.push({
          code: 'invalid-port-mapping',
          message: `Port mapping ports must be integers in 1..65535, got: ${port}`,
          detail: String(port),
        });
      }
    }
    if (seenPorts.has(mapping.webviewPort)) {
      issues.push({
        code: 'duplicate-webview-port',
        message: `Duplicate webviewPort in portMapping: ${mapping.webviewPort}`,
        detail: String(mapping.webviewPort),
      });
    }
    seenPorts.add(mapping.webviewPort);
  }
  if (Array.isArray(options.enableCommandUris)) {
    for (const command of options.enableCommandUris) {
      if (!COMMAND_ID.test(command)) {
        issues.push({
          code: 'invalid-command-uri-allowlist',
          message: `enableCommandUris entries must be command ids: ${command}`,
          detail: command,
        });
      }
    }
  }
  return issues;
}

/** Body classes VS Code stamps on every webview document. */
export function webviewBodyClasses(kind: WebviewThemeKind): string[] {
  return [`vscode-${kind}`];
}

/** `data-vscode-theme-kind` value for a theme kind. */
export function webviewThemeKindAttribute(kind: WebviewThemeKind): string {
  return `vscode-${kind}`;
}

function webviewVarName(key: string): string {
  // VS Code replaces only the dot: editorLineNumber.foreground
  // becomes --vscode-editorLineNumber-foreground, case preserved.
  return `--vscode-${key.replace(/\./g, '-')}`;
}

export interface WebviewThemeVariables {
  /** `--vscode-*` custom properties, ready to stamp on the document. */
  variables: Record<string, string>;
  /** Colour keys whose Dockflow var was absent — named, not dropped. */
  missing: string[];
}

/**
 * Theme variables for a webview document: every VS Code colour key in
 * VSCODE_COLOR_MAP becomes `--vscode-<key with dots as dashes>` carrying the
 * resolved Dockflow var value, plus the font variables VS Code
 * defines when the caller supplies them. Keys with no resolved value
 * are listed in `missing`.
 */
export function webviewThemeVariables(
  dockflowVars: Record<string, string>,
  fonts?: {
    fontFamily?: string | undefined;
    fontSize?: string | undefined;
    fontWeight?: string | undefined;
    editorFontFamily?: string | undefined;
    editorFontSize?: string | undefined;
    editorFontWeight?: string | undefined;
  },
): WebviewThemeVariables {
  const variables: Record<string, string> = {};
  const missing: string[] = [];
  for (const [colorKey, dockflowVar] of Object.entries(VSCODE_COLOR_MAP)) {
    const value = dockflowVars[dockflowVar];
    if (value === undefined || value === '') {
      missing.push(colorKey);
    } else {
      variables[webviewVarName(colorKey)] = value;
    }
  }
  const fontVars: [string, string | undefined][] = [
    ['--vscode-font-family', fonts?.fontFamily],
    ['--vscode-font-size', fonts?.fontSize],
    ['--vscode-font-weight', fonts?.fontWeight],
    ['--vscode-editor-font-family', fonts?.editorFontFamily],
    ['--vscode-editor-font-size', fonts?.editorFontSize],
    ['--vscode-editor-font-weight', fonts?.editorFontWeight],
  ];
  for (const [name, value] of fontVars) {
    if (value) variables[name] = value;
  }
  return { variables, missing };
}

const NONCE = /^[A-Za-z0-9+/=_-]{16,}$/;

/**
 * The Content-Security-Policy a webview document carries, following
 * VS Code's documented template: everything denied by default, local
 * resources only through the webview's own `cspSource`, scripts only
 * under a per-document nonce (and only when scripts are enabled).
 */
export function webviewContentSecurityPolicy(options: {
  cspSource: string;
  enableScripts?: boolean | undefined;
  nonce?: string | undefined;
}): { policy: string | null; issues: WebviewIssue[] } {
  const issues: WebviewIssue[] = [];
  if (options.enableScripts && !options.nonce) {
    issues.push({
      code: 'scripts-without-nonce',
      message: 'enableScripts requires a per-document nonce for script-src',
    });
  }
  if (options.nonce && !NONCE.test(options.nonce)) {
    issues.push({
      code: 'invalid-nonce',
      message: 'Webview nonce must be at least 16 base64-ish characters',
    });
  }
  if (issues.length > 0) return { policy: null, issues };
  const scriptSrc = options.enableScripts ? `'nonce-${options.nonce}'` : `'none'`;
  const policy = [
    `default-src 'none'`,
    `img-src ${options.cspSource} https: data:`,
    `media-src ${options.cspSource} https: data:`,
    `style-src ${options.cspSource} 'unsafe-inline'`,
    `font-src ${options.cspSource}`,
    `script-src ${scriptSrc}`,
    `connect-src ${options.cspSource} https:`,
  ].join('; ');
  return { policy, issues };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * The document shell VS Code wraps extension HTML in: CSP meta,
 * theme body class + attributes, and the `--vscode-*` variables on
 * `:root`. Refuses (html null) when options or CSP are invalid.
 */
export function buildWebviewDocument(input: {
  options: WebviewPanelOptions;
  themeKind: WebviewThemeKind;
  themeName: string;
  dockflowVars: Record<string, string>;
  cspSource: string;
  nonce?: string | undefined;
  bodyHtml: string;
}): { html: string | null; issues: WebviewIssue[]; missingThemeVars: string[] } {
  const issues = validateWebviewPanelOptions(input.options);
  const csp = webviewContentSecurityPolicy({
    cspSource: input.cspSource,
    enableScripts: input.options.enableScripts,
    nonce: input.nonce,
  });
  issues.push(...csp.issues);
  const theme = webviewThemeVariables(input.dockflowVars);
  if (issues.length > 0 || !csp.policy) {
    return { html: null, issues, missingThemeVars: theme.missing };
  }
  const vars = Object.entries(theme.variables)
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');
  const html = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="UTF-8">',
    `<meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp.policy)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `<title>${escapeHtml(input.options.title)}</title>`,
    `<style>:root { ${vars} }</style>`,
    '</head>',
    `<body class="${webviewBodyClasses(input.themeKind).join(' ')}"` +
      ` data-vscode-theme-kind="${webviewThemeKindAttribute(input.themeKind)}"` +
      ` data-vscode-theme-name="${escapeHtml(input.themeName)}">`,
    input.bodyHtml,
    '</body>',
    '</html>',
  ].join('\n');
  return { html, issues, missingThemeVars: theme.missing };
}

/**
 * `webview.asWebviewUri` confinement: resolve a resource path against
 * the declared localResourceRoots. Absolute paths, schemes, NUL and
 * `..` escapes are refused by name; the result is the root-relative
 * path the host serves, never a path outside a root.
 */
export function resolveWebviewResource(
  roots: string[],
  resourcePath: string,
): { root: string; relativePath: string } | { issue: WebviewIssue } {
  if (
    !resourcePath ||
    resourcePath.includes('\0') ||
    (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(resourcePath) && !/^[A-Za-z]:[\\/]/.test(resourcePath)) ||
    resourcePath.startsWith('//')
  ) {
    return {
      issue: {
        code: 'invalid-resource-path',
        message: `Webview resource must be a plain path: ${resourcePath || '(empty)'}`,
        detail: resourcePath,
      },
    };
  }
  const normalized = resourcePath.replace(/\\/g, '/');
  for (const root of roots) {
    const cleanRoot = root.replace(/\\/g, '/').replace(/\/+$/, '');
    const candidate = isAbsoluteRoot(normalized)
      ? normalized
      : `${cleanRoot}/${normalized.replace(/^\.\//, '')}`;
    const segments: string[] = [];
    let escaped = false;
    for (const segment of candidate.split('/')) {
      if (segment === '' || segment === '.') continue;
      if (segment === '..') {
        if (segments.length === 0) escaped = true;
        else segments.pop();
      } else {
        segments.push(segment);
      }
    }
    const drive = /^[A-Za-z]:/.test(cleanRoot) ? '' : '/';
    const resolved = `${drive}${segments.join('/')}`;
    if (!escaped && (resolved === cleanRoot || resolved.startsWith(`${cleanRoot}/`))) {
      return { root, relativePath: resolved.slice(cleanRoot.length).replace(/^\//, '') };
    }
  }
  return {
    issue: {
      code: 'resource-escapes-roots',
      message: `Webview resource is outside every localResourceRoot: ${resourcePath}`,
      detail: resourcePath,
    },
  };
}

/** Upper bound on one postMessage payload, serialized. */
export const WEBVIEW_MESSAGE_MAX_BYTES = 256 * 1024;

/**
 * Host↔webview message shape: a plain object with a string `type`.
 * A `{ type: 'command', command }` message is checked against the
 * panel's enableCommandUris allowlist when one is declared.
 */
export function validateWebviewMessage(
  message: unknown,
  options?: { enableCommandUris?: boolean | string[] | undefined },
): WebviewIssue[] {
  const issues: WebviewIssue[] = [];
  if (typeof message !== 'object' || message === null || Array.isArray(message)) {
    return [{ code: 'invalid-message', message: 'Webview message must be a plain object' }];
  }
  const record = message as Record<string, unknown>;
  if (typeof record.type !== 'string' || !record.type) {
    issues.push({ code: 'invalid-message', message: 'Webview message needs a string type' });
  }
  let serialized = '';
  try {
    serialized = JSON.stringify(message) ?? '';
  } catch {
    issues.push({ code: 'invalid-message', message: 'Webview message is not serializable' });
  }
  if (serialized.length > WEBVIEW_MESSAGE_MAX_BYTES) {
    issues.push({
      code: 'message-too-large',
      message: `Webview message exceeds ${WEBVIEW_MESSAGE_MAX_BYTES} bytes serialized`,
    });
  }
  if (record.type === 'command') {
    const command = record.command;
    const allowlist = options?.enableCommandUris;
    if (typeof command !== 'string' || !COMMAND_ID.test(command)) {
      issues.push({
        code: 'invalid-message',
        message: 'Command message needs a valid command id',
      });
    } else if (allowlist === undefined || allowlist === false) {
      issues.push({
        code: 'command-not-allowed',
        message: `Command URIs are not enabled for this panel: ${command}`,
        detail: command,
      });
    } else if (Array.isArray(allowlist) && !allowlist.includes(command)) {
      issues.push({
        code: 'command-not-allowed',
        message: `Command is not in the enableCommandUris allowlist: ${command}`,
        detail: command,
      });
    }
  }
  return issues;
}

export interface WebviewRestorePlan {
  /** Panels whose viewType has a registered serializer, in input order. */
  restorable: string[];
  issues: WebviewIssue[];
}

/**
 * Serializer restore planning (`registerWebviewPanelSerializer`):
 * a persisted panel restores only when its viewType has exactly one
 * registered serializer; duplicates and unregistered viewTypes are
 * named, never silently dropped.
 */
export function planWebviewRestore(
  persistedViewTypes: string[],
  registeredSerializers: string[],
): WebviewRestorePlan {
  const issues: WebviewIssue[] = [];
  const registered = new Set<string>();
  for (const viewType of registeredSerializers) {
    if (registered.has(viewType)) {
      issues.push({
        code: 'duplicate-serializer',
        message: `Duplicate webview serializer registration: ${viewType}`,
        detail: viewType,
      });
    }
    registered.add(viewType);
  }
  const restorable: string[] = [];
  for (const viewType of persistedViewTypes) {
    if (registered.has(viewType)) {
      restorable.push(viewType);
    } else {
      issues.push({
        code: 'unregistered-serializer',
        message: `No serializer registered for persisted webview panel: ${viewType}`,
        detail: viewType,
      });
    }
  }
  return { restorable, issues };
}

export interface WebviewPanelPlan {
  issues: WebviewIssue[];
  bodyClasses: string[];
  themeKindAttribute: string;
  variables: Record<string, string>;
  missingThemeVars: string[];
  contentSecurityPolicy: string | null;
}

/** Aggregate plan for one panel: options + theme + CSP, no document. */
export function planWebviewPanel(input: {
  options: WebviewPanelOptions;
  themeKind: WebviewThemeKind;
  dockflowVars: Record<string, string>;
  cspSource: string;
  nonce?: string | undefined;
}): WebviewPanelPlan {
  const issues = validateWebviewPanelOptions(input.options);
  const csp = webviewContentSecurityPolicy({
    cspSource: input.cspSource,
    enableScripts: input.options.enableScripts,
    nonce: input.nonce,
  });
  issues.push(...csp.issues);
  const theme = webviewThemeVariables(input.dockflowVars);
  return {
    issues,
    bodyClasses: webviewBodyClasses(input.themeKind),
    themeKindAttribute: webviewThemeKindAttribute(input.themeKind),
    variables: theme.variables,
    missingThemeVars: theme.missing,
    contentSecurityPolicy: csp.policy,
  };
}
