import { SLIDE_FONT_SIZE } from '../slide-font';
import {
  type SlidePlaceholder,
  type SlidePlaceholderType,
  slidePlaceholderSchema,
} from '../slide-model';
import { PROMPTS } from './part-01';

export function masterPlaceholders(types: SlidePlaceholderType[]): SlidePlaceholder[] {
  return types.map((type, i) =>
    slidePlaceholderSchema.parse({
      id: `master-${type}`,
      type,
      prompt: PROMPTS[type],
      x: type === 'slideNumber' ? 11.5 : 0.7,
      y: type === 'date' || type === 'footer' || type === 'slideNumber' ? 6.9 : 0.6 + i * 1.2,
      w: type === 'slideNumber' ? 1.2 : 5,
      h: 0.5,
      fontSize: SLIDE_FONT_SIZE.caption,
    }),
  );
}
