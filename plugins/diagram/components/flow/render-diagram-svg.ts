import { computedThemeVar } from '@/lib/computed-theme-var';
import { themeColorHex } from '@/lib/theme-color-hex';
import { loadMermaid } from './load-mermaid';

/** Render Mermaid source to SVG with the active theme's CSS vars. */
export async function renderDiagramSvg(
  source: string,
  idSuffix: string,
  resolvedTheme: 'dark' | 'light',
): Promise<string> {
  const mermaid = await loadMermaid();
  const v = (name: string, fallback: string) =>
    fallback === 'transparent' && computedThemeVar(name) === 'transparent'
      ? 'transparent'
      : themeColorHex(name, fallback);
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    fontFamily: v('--font-sans', 'inherit'),
    themeVariables: {
      darkMode: resolvedTheme === 'dark',
      background: v('--mermaid-background', 'transparent'),
      primaryColor: v('--mermaid-primary', '#1f2020'),
      primaryTextColor: v('--mermaid-primary-text', '#cccccc'),
      primaryBorderColor: v('--mermaid-primary-border', '#9370db'),
      lineColor: v('--mermaid-line', '#d3d3d3'),
      secondaryColor: v('--mermaid-secondary', '#2a2a2a'),
      tertiaryColor: v('--mermaid-tertiary', '#1a1a1a'),
      noteBkgColor: v('--mermaid-note-background', '#fff5ad'),
      noteTextColor: v('--mermaid-note-text', '#333333'),
      errorBkgColor: v('--mermaid-error-background', '#552222'),
      errorTextColor: v('--mermaid-error-text', '#ffcccc'),
      fontFamily: v('--font-sans', 'inherit'),
    },
  });
  const { svg: rendered } = await mermaid.render(`dockflow-diagram-${idSuffix}`, source);
  return rendered;
}
