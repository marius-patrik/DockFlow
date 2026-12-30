import { describe, expect, test } from 'bun:test';
import {
  buildWebviewDocument,
  planWebviewPanel,
  planWebviewRestore,
  resolveWebviewResource,
  validateWebviewMessage,
  validateWebviewPanelOptions,
  webviewBodyClasses,
  webviewContentSecurityPolicy,
  webviewThemeVariables,
} from '../../../packages/client/src/lib/vscode-extension-webview';
import { VSCODE_COLOR_MAP } from '../../../packages/lib/src/vscode-color-map';

const validOptions = {
  viewType: 'acme.preview',
  title: 'Preview',
  enableScripts: true,
  localResourceRoots: ['/ext/media'],
  portMapping: [{ webviewPort: 3000, extensionHostPort: 3001 }],
  enableCommandUris: ['acme.open'],
};

describe('VS Code extension webview framework (PLAN row 49)', () => {
  test('valid options pass; each invalid option is named', () => {
    expect(validateWebviewPanelOptions(validOptions)).toEqual([]);
    const codes = validateWebviewPanelOptions({
      viewType: 'not a view type!',
      title: '  ',
      localResourceRoots: ['relative/root', '/ext/../etc'],
      portMapping: [
        { webviewPort: 0, extensionHostPort: 70000 },
        { webviewPort: 3000, extensionHostPort: 3001 },
        { webviewPort: 3000, extensionHostPort: 3002 },
      ],
      enableCommandUris: ['ok.command', 'bad command!'],
    }).map((issue) => issue.code);
    expect(codes).toContain('invalid-view-type');
    expect(codes).toContain('missing-title');
    expect(codes).toContain('relative-resource-root');
    expect(codes).toContain('resource-root-traversal');
    expect(codes).toContain('invalid-port-mapping');
    expect(codes).toContain('duplicate-webview-port');
    expect(codes).toContain('invalid-command-uri-allowlist');
  });

  test('theme variables map colour keys to --vscode-* and name missing', () => {
    const theme = webviewThemeVariables(
      { '--editor-background': '#1e1e1e', '--sidebar': '#252526' },
      { fontFamily: 'Inter', editorFontSize: '14px' },
    );
    expect(theme.variables['--vscode-editor-background']).toBe('#1e1e1e');
    expect(theme.variables['--vscode-sideBar-background']).toBe('#252526');
    expect(theme.variables['--vscode-font-family']).toBe('Inter');
    expect(theme.variables['--vscode-editor-font-size']).toBe('14px');
    expect(theme.missing).toContain('editor.foreground');
    expect(theme.missing.length).toBe(Object.keys(VSCODE_COLOR_MAP).length - 2);
    expect(webviewBodyClasses('high-contrast-light')).toEqual(['vscode-high-contrast-light']);
  });

  test('CSP denies by default; scripts need a valid nonce', () => {
    const noScripts = webviewContentSecurityPolicy({ cspSource: 'https://webview.example' });
    expect(noScripts.issues).toEqual([]);
    expect(noScripts.policy).toContain(`default-src 'none'`);
    expect(noScripts.policy).toContain(`script-src 'none'`);
    expect(noScripts.policy).toContain('img-src https://webview.example https: data:');

    const missing = webviewContentSecurityPolicy({ cspSource: 'x', enableScripts: true });
    expect(missing.policy).toBeNull();
    expect(missing.issues.map((i) => i.code)).toEqual(['scripts-without-nonce']);

    const short = webviewContentSecurityPolicy({
      cspSource: 'x',
      enableScripts: true,
      nonce: 'short',
    });
    expect(short.policy).toBeNull();
    expect(short.issues.map((i) => i.code)).toEqual(['invalid-nonce']);

    const ok = webviewContentSecurityPolicy({
      cspSource: 'x',
      enableScripts: true,
      nonce: 'abcDEF1234567890+/=',
    });
    expect(ok.policy).toContain(`script-src 'nonce-abcDEF1234567890+/='`);
  });

  test('document shell carries CSP, theme class/attrs, vars; refuses invalid', () => {
    const built = buildWebviewDocument({
      options: { ...validOptions, title: 'A <b> & "c"' },
      themeKind: 'dark',
      themeName: 'Default Dark Modern',
      dockflowVars: { '--editor-background': '#111' },
      cspSource: 'https://webview.example',
      nonce: 'abcDEF1234567890',
      bodyHtml: '<p>hi</p>',
    });
    expect(built.issues).toEqual([]);
    expect(built.html).toContain('Content-Security-Policy');
    expect(built.html).toContain('class="vscode-dark"');
    expect(built.html).toContain('data-vscode-theme-kind="vscode-dark"');
    expect(built.html).toContain('data-vscode-theme-name="Default Dark Modern"');
    expect(built.html).toContain('--vscode-editor-background: #111;');
    expect(built.html).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot;</title>');
    expect(built.missingThemeVars.length).toBeGreaterThan(0);

    const refused = buildWebviewDocument({
      options: { viewType: '', title: '' },
      themeKind: 'light',
      themeName: 'x',
      dockflowVars: {},
      cspSource: 'x',
      bodyHtml: '',
    });
    expect(refused.html).toBeNull();
    expect(refused.issues.map((i) => i.code)).toContain('invalid-view-type');
  });

  test('resource resolution stays inside roots, escapes refused by name', () => {
    expect(resolveWebviewResource(['/ext/media'], 'img/logo.png')).toEqual({
      root: '/ext/media',
      relativePath: 'img/logo.png',
    });
    expect(resolveWebviewResource(['/ext/media'], '/ext/media/a/../b.css')).toEqual({
      root: '/ext/media',
      relativePath: 'b.css',
    });
    expect(resolveWebviewResource(['C:\\ext\\media'], 'C:\\ext\\media\\x.js')).toEqual({
      root: 'C:\\ext\\media',
      relativePath: 'x.js',
    });
    for (const escaping of ['../secret', '/etc/passwd', 'a/../../secret']) {
      const result = resolveWebviewResource(['/ext/media'], escaping);
      expect('issue' in result && result.issue.code).toBe('resource-escapes-roots');
    }
    for (const invalid of ['', 'https://evil.example/x', '//evil.example/x']) {
      const result = resolveWebviewResource(['/ext/media'], invalid);
      expect('issue' in result && result.issue.code).toBe('invalid-resource-path');
    }
  });

  test('messages need a type; command messages obey the allowlist', () => {
    expect(validateWebviewMessage({ type: 'ready' })).toEqual([]);
    expect(validateWebviewMessage(null).map((i) => i.code)).toEqual(['invalid-message']);
    expect(validateWebviewMessage([1]).map((i) => i.code)).toEqual(['invalid-message']);
    expect(validateWebviewMessage({}).map((i) => i.code)).toEqual(['invalid-message']);
    expect(
      validateWebviewMessage(
        { type: 'command', command: 'acme.open' },
        { enableCommandUris: ['acme.open'] },
      ),
    ).toEqual([]);
    expect(
      validateWebviewMessage(
        { type: 'command', command: 'acme.other' },
        { enableCommandUris: ['acme.open'] },
      ).map((i) => i.code),
    ).toEqual(['command-not-allowed']);
    expect(
      validateWebviewMessage({ type: 'command', command: 'acme.open' }).map((i) => i.code),
    ).toEqual(['command-not-allowed']);
    expect(
      validateWebviewMessage(
        { type: 'command', command: 'acme.open' },
        { enableCommandUris: true },
      ),
    ).toEqual([]);
    expect(
      validateWebviewMessage({ type: 'blob', data: 'x'.repeat(300_000) }).map((i) => i.code),
    ).toContain('message-too-large');
  });

  test('restore planning names duplicate and unregistered serializers', () => {
    const plan = planWebviewRestore(
      ['acme.preview', 'gone.panel', 'acme.preview'],
      ['acme.preview', 'acme.preview'],
    );
    expect(plan.restorable).toEqual(['acme.preview', 'acme.preview']);
    expect(plan.issues.map((i) => i.code)).toEqual([
      'duplicate-serializer',
      'unregistered-serializer',
    ]);
    expect(planWebviewRestore([], [])).toEqual({ restorable: [], issues: [] });
  });

  test('aggregate plan combines options, theme and CSP', () => {
    const plan = planWebviewPanel({
      options: validOptions,
      themeKind: 'light',
      dockflowVars: { '--editor-background': '#fff' },
      cspSource: 'https://webview.example',
      nonce: 'abcDEF1234567890',
    });
    expect(plan.issues).toEqual([]);
    expect(plan.bodyClasses).toEqual(['vscode-light']);
    expect(plan.themeKindAttribute).toBe('vscode-light');
    expect(plan.variables['--vscode-editor-background']).toBe('#fff');
    expect(plan.contentSecurityPolicy).toContain(`default-src 'none'`);
  });
});
