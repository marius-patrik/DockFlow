import type { AltTextKind, AltTextTarget, GeneratedAlt } from './accessibility-model';
import { kindLabel } from './kind-label';

/**
 * Server-side description generation from the object's own data
 * (chart title/series, shape text, caption, file name, equation
 * source). A vision-model provider plugs into this same contract.
 */
export function generateAltDescription(target: {
  kind: AltTextKind;
  context?: Partial<AltTextTarget['context']>;
}): GeneratedAlt {
  const context = target.context ?? {};
  const caption = (context.caption ?? '').replace(/^figure\s*\d+\s*[:.-]\s*/i, '').trim();
  if (caption) return { description: caption, confidence: 'high', basis: 'caption' };
  if (target.kind === 'chart' && (context.chartTitle || context.seriesNames?.length)) {
    const series = context.seriesNames?.length ? ` Series: ${context.seriesNames.join(', ')}.` : '';
    return {
      description: `Chart${context.chartTitle ? `: ${context.chartTitle}` : ''}.${series}`.trim(),
      confidence: 'high',
      basis: 'chart-data',
    };
  }
  if (context.shapeText) {
    return { description: context.shapeText.trim(), confidence: 'high', basis: 'shape-text' };
  }
  if (target.kind === 'equation' && context.equationSource) {
    return {
      description: `Equation: ${context.equationSource.trim()}`,
      confidence: 'medium',
      basis: 'equation-source',
    };
  }
  if (context.fileName) {
    const name = context.fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (name && !/^(img|dsc|pxl|screenshot|image|photo)\s*\d*$/i.test(name)) {
      return {
        description: name[0]!.toUpperCase() + name.slice(1),
        confidence: 'medium',
        basis: 'file-name',
      };
    }
  }
  return {
    description: `${kindLabel(target.kind)} — add a description of what it shows.`,
    confidence: 'low',
    basis: 'kind-only',
  };
}
