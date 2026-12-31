import type { RegressionSuite } from './verification';

/**
 * Regression selection for an engine change: which suites must run.
 * Fail closed — an unrecognised document-engine path selects the full
 * document set rather than skipping.
 */
export function selectRegressionSuites(changedFiles: string[]): RegressionSuite[] {
  const suites = new Set<RegressionSuite>();
  for (const file of changedFiles) {
    if (
      /^packages\/client\/src\/lib\/document\//.test(file) ||
      file === 'packages/client/src/lib/document.ts'
    ) {
      suites.add('document-unit');
      suites.add('document-verification');
      suites.add('typecheck');
    } else if (/^packages\/server\/src\/(document|pdf|tiptap)/.test(file)) {
      suites.add('document-unit');
      suites.add('document-smoke');
      suites.add('document-verification');
      suites.add('typecheck');
    } else if (
      /^packages\/client\/src\/components\/document\//.test(file) ||
      /^packages\/client\/src\/panels\/Document/.test(file)
    ) {
      suites.add('document-unit');
      suites.add('typecheck');
      suites.add('lint');
    } else if (/^\.dev\/tests\/unit\/document-/.test(file)) {
      suites.add('document-unit');
    } else if (/parity\/document\.md$/.test(file)) {
      suites.add('document-verification');
    } else if (/\.(ts|tsx)$/.test(file)) {
      suites.add('typecheck');
      suites.add('lint');
    }
  }
  if (changedFiles.length > 0 && suites.size === 0) {
    suites.add('document-unit');
    suites.add('document-verification');
  }
  return [...suites].sort();
}
