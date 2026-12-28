/** Client capabilities declared to language servers
 * (see session.ts). */

/** Union of editor + agent client capabilities, declared once. */
export function clientCapabilities(): Record<string, unknown> {
  const dynamic = { dynamicRegistration: true };
  return {
    workspace: {
      applyEdit: true,
      workspaceEdit: { documentChanges: true, resourceOperations: ['create', 'rename', 'delete'] },
      configuration: true,
      workspaceFolders: true,
      symbol: { ...dynamic, symbolKind: { valueSet: range(1, 26) } },
      executeCommand: dynamic,
      didChangeConfiguration: dynamic,
      didChangeWatchedFiles: dynamic,
      diagnostics: { refreshSupport: true },
      semanticTokens: { refreshSupport: true },
      codeLens: { refreshSupport: true },
      inlayHint: { refreshSupport: true },
    },
    textDocument: {
      synchronization: { ...dynamic, willSave: false, didSave: true },
      completion: {
        ...dynamic,
        completionItem: {
          snippetSupport: true,
          commitCharactersSupport: true,
          documentationFormat: ['markdown', 'plaintext'],
          deprecatedSupport: true,
          preselectSupport: true,
          labelDetailsSupport: true,
          resolveSupport: { properties: ['documentation', 'detail', 'additionalTextEdits'] },
        },
        contextSupport: true,
      },
      hover: { ...dynamic, contentFormat: ['markdown', 'plaintext'] },
      signatureHelp: {
        ...dynamic,
        signatureInformation: {
          documentationFormat: ['markdown', 'plaintext'],
          parameterInformation: { labelOffsetSupport: true },
          activeParameterSupport: true,
        },
        contextSupport: true,
      },
      references: dynamic,
      documentHighlight: dynamic,
      documentSymbol: {
        ...dynamic,
        symbolKind: { valueSet: range(1, 26) },
        hierarchicalDocumentSymbolSupport: true,
      },
      formatting: dynamic,
      rangeFormatting: dynamic,
      onTypeFormatting: dynamic,
      declaration: { ...dynamic, linkSupport: true },
      definition: { ...dynamic, linkSupport: true },
      typeDefinition: { ...dynamic, linkSupport: true },
      implementation: { ...dynamic, linkSupport: true },
      codeAction: {
        ...dynamic,
        codeActionLiteralSupport: {
          codeActionKind: {
            valueSet: [
              '',
              'quickfix',
              'refactor',
              'refactor.extract',
              'refactor.inline',
              'refactor.rewrite',
              'source',
              'source.organizeImports',
              'source.fixAll',
            ],
          },
        },
        isPreferredSupport: true,
        disabledSupport: true,
        dataSupport: true,
        resolveSupport: { properties: ['edit', 'command'] },
        honorsChangeAnnotations: true,
      },
      codeLens: dynamic,
      documentLink: { ...dynamic, tooltipSupport: true },
      colorProvider: dynamic,
      rename: { ...dynamic, prepareSupport: true, honorsChangeAnnotations: true },
      publishDiagnostics: {
        relatedInformation: true,
        versionSupport: true,
        codeDescriptionSupport: true,
        dataSupport: true,
        tagSupport: { valueSet: [1, 2] },
      },
      diagnostic: { ...dynamic, relatedDocumentSupport: true },
      foldingRange: { ...dynamic, rangeLimit: 5000, lineFoldingOnly: true },
      selectionRange: dynamic,
      prepareCallHierarchy: dynamic,
      semanticTokens: {
        ...dynamic,
        requests: { range: true, full: { delta: true } },
        tokenTypes: [],
        tokenModifiers: [],
        formats: ['relative'],
        overlappingTokenSupport: false,
        multilineTokenSupport: false,
        serverCancelSupport: true,
        augmentsSyntaxTokens: true,
      },
      linkedEditingRange: dynamic,
      inlayHint: dynamic,
      typeHierarchy: dynamic,
      inlineValue: dynamic,
    },
    window: {
      workDoneProgress: true,
      showMessage: { messageActionItem: { additionalPropertiesSupport: true } },
      showDocument: { support: true },
    },
    general: {
      regularExpressions: { engine: 'ECMAScript', version: 'ES2020' },
      markdown: { parser: 'marked', version: '1.1.0' },
      staleRequestSupport: { cancel: true, retryOnContentModified: [] },
      positionEncodings: ['utf-16'],
    },
  };
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
