import { coverTemplate } from '@dockflow/lib/document/cover-template';
import type {
  CoverBlock,
  CoverField,
  CoverProperties,
  CoverTemplate,
} from '@dockflow/lib/document/insert-pages';

function textBlock(
  template: CoverTemplate,
  field: CoverField,
  text: string,
  options: { sizePt: number; bold?: boolean; colour?: string; spaceBeforePt?: number },
): CoverBlock {
  const marks: NonNullable<CoverBlock['content']>[number]['marks'] = [
    { type: 'characterFormat', attrs: { fontSizePt: options.sizePt } },
  ];
  if (options.bold) marks.push({ type: 'bold' });
  if (options.colour) marks.push({ type: 'textColour', attrs: { color: options.colour } });
  return {
    type: field === 'title' ? 'heading' : 'paragraph',
    attrs: {
      ...(field === 'title' ? { level: 1 } : {}),
      coverField: field,
      coverTemplate: template.id,
      textAlign: template.align,
      ...(options.spaceBeforePt ? { spaceBeforePt: options.spaceBeforePt } : {}),
    },
    content: [{ type: 'text', text, marks }],
  };
}

function ruleBlock(template: CoverTemplate): CoverBlock {
  return {
    type: 'paragraph',
    attrs: {
      coverField: 'rule',
      coverTemplate: template.id,
      textAlign: template.align,
      spaceBeforePt: 12,
      spaceAfterPt: 12,
      borderPreset: 'bottom',
      borderColor: template.accent,
      borderWidthPt: 2.25,
      borderStyle: 'solid',
    },
    content: [],
  };
}

function spacerBlock(template: CoverTemplate, spaceBeforePt: number): CoverBlock {
  return {
    type: 'paragraph',
    attrs: { coverField: 'spacer', coverTemplate: template.id, spaceBeforePt },
    content: [],
  };
}

/**
 * Build the cover blocks for a template + properties. The trailing
 * empty paragraph carries `pageBreakBefore`, so body text starts on
 * page 2; it is tagged `spacer` so removal takes it with the cover.
 */
export function buildCoverPage(templateId: unknown, properties: CoverProperties): CoverBlock[] {
  const template = coverTemplate(templateId);
  const blocks: CoverBlock[] = [spacerBlock(template, template.topSpacePt)];
  if (template.rule === 'above-title') blocks.push(ruleBlock(template));
  blocks.push(
    textBlock(
      template,
      'title',
      template.uppercaseTitle ? properties.title.toUpperCase() : properties.title,
      { sizePt: template.titleSizePt, bold: true, colour: template.accent },
    ),
  );
  if (template.rule === 'below-title') blocks.push(ruleBlock(template));
  if (properties.subtitle) {
    blocks.push(
      textBlock(template, 'subtitle', properties.subtitle, {
        sizePt: template.subtitleSizePt,
        spaceBeforePt: 12,
      }),
    );
  }
  if (template.rule === 'below-subtitle') blocks.push(ruleBlock(template));
  let firstMeta = true;
  for (const field of template.metaOrder) {
    const value = properties[field];
    if (!value) continue;
    blocks.push(
      textBlock(template, field, value, {
        sizePt: field === 'company' ? 13 : 12,
        bold: field === 'company',
        spaceBeforePt: firstMeta ? 72 : 6,
      }),
    );
    firstMeta = false;
  }
  blocks.push({
    type: 'paragraph',
    attrs: { coverField: 'spacer', coverTemplate: template.id, pageBreakBefore: true },
    content: [],
  });
  return blocks;
}
