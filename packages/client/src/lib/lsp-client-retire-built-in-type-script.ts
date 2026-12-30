import { monaco } from '@dockflow/plugin-code/functions/monaco';

/**
 * Monaco's built-in TS/JS worker retires where the real server is
 * active, so completions/diagnostics never compete or duplicate.
 */
export function retireBuiltInTypeScript(serverId: string): void {
  if (serverId !== 'typescript') return;
  const mode = {
    completionItems: false,
    hovers: false,
    definitions: false,
    references: false,
    documentSymbols: false,
    rename: false,
    signatureHelp: false,
    documentHighlights: false,
    codeActions: false,
    diagnostics: false,
    inlayHints: false,
  };
  monaco.typescript.typescriptDefaults.setModeConfiguration(mode);
  monaco.typescript.javascriptDefaults.setModeConfiguration(mode);
  const diagnostics = { noSemanticValidation: true, noSyntaxValidation: true };
  monaco.typescript.typescriptDefaults.setDiagnosticsOptions(diagnostics);
  monaco.typescript.javascriptDefaults.setDiagnosticsOptions(diagnostics);
}
