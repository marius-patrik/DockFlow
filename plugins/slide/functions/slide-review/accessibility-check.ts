import type { SlideDeck } from '../slide-model';
import { contrastRatio } from './contrast-ratio';
import { type AccessibilityIssue, ALT_KINDS } from './part-01';

export function accessibilityCheck(deck: SlideDeck): AccessibilityIssue[] {
  const issues: AccessibilityIssue[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    const title = slide.shapes.find((s) => s.role === 'title' && s.text.trim());
    if (!title)
      issues.push({
        level: 'error',
        kind: 'missing-title',
        slideIndex,
        shapeId: '',
        message: 'Slide has no title',
        fix: 'Add a title placeholder with text',
      });
    const firstText = slide.shapes.find((s) => s.text.trim());
    if (title && firstText && firstText.id !== title.id)
      issues.push({
        level: 'warning',
        kind: 'reading-order',
        slideIndex,
        shapeId: title.id,
        message: 'Title is not first in reading order',
        fix: 'Move the title shape to the front',
      });
    for (const shape of slide.shapes) {
      if (ALT_KINDS.has(shape.kind) && !shape.altText.trim())
        issues.push({
          level: 'error',
          kind: 'missing-alt-text',
          slideIndex,
          shapeId: shape.id,
          message: `${shape.kind} has no alt text`,
          fix: 'Add alt text describing the content',
        });
      if (
        (shape.kind === 'video' || shape.kind === 'audio') &&
        slide.recording.captions.length === 0
      )
        issues.push({
          level: 'warning',
          kind: 'missing-captions',
          slideIndex,
          shapeId: shape.id,
          message: 'Media has no captions',
          fix: 'Add captions in Record or media settings',
        });
      if (shape.text.trim() && shape.fontSize < 12)
        issues.push({
          level: 'tip',
          kind: 'tiny-text',
          slideIndex,
          shapeId: shape.id,
          message: `Text is ${shape.fontSize}pt`,
          fix: 'Use at least 12pt text',
        });
      if (shape.text.trim()) {
        const ratio = contrastRatio(shape.color, slide.background);
        if (ratio !== null && ratio < 4.5)
          issues.push({
            level: 'warning',
            kind: 'low-contrast',
            slideIndex,
            shapeId: shape.id,
            message: `Contrast ${ratio.toFixed(1)}:1 is below 4.5:1`,
            fix: 'Darken text or lighten the background',
          });
      }
    }
  });
  return issues.slice(0, 1_000);
}
