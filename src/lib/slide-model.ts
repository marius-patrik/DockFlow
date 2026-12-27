import { z } from 'zod';

/** Slide deck model shared by client editor and server PPTX conversion.
 * Coordinates are inches, origin top-left (the PPTX unit). */
export const slideShapeSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['text', 'rect', 'ellipse', 'line', 'image']),
  x: z.number().min(-20).max(40),
  y: z.number().min(-20).max(40),
  w: z.number().min(0.05).max(40),
  h: z.number().min(0.02).max(40),
  rotation: z.number().min(-360).max(360).default(0),
  text: z.string().max(20_000).default(''),
  fontSize: z.number().min(6).max(200).default(24),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  color: z.string().max(32).default('#111111'),
  fill: z.string().max(32).default('transparent'),
  lineColor: z.string().max(32).default('transparent'),
  align: z.enum(['left', 'center', 'right']).default('left'),
  imageDataUrl: z.string().max(8_000_000).optional(),
});
export type SlideShape = z.infer<typeof slideShapeSchema>;

export const slideSchema = z.object({
  id: z.string().min(1).max(64),
  background: z.string().max(32).default('#ffffff'),
  notes: z.string().max(20_000).default(''),
  shapes: z.array(slideShapeSchema).max(500),
});
export type Slide = z.infer<typeof slideSchema>;

export const slideDeckSchema = z.object({
  title: z.string().max(300).default('Untitled presentation'),
  widthIn: z.number().min(4).max(30).default(13.333),
  heightIn: z.number().min(3).max(30).default(7.5),
  slides: z.array(slideSchema).min(1).max(500),
});
export type SlideDeck = z.infer<typeof slideDeckSchema>;

export function newSlideId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function blankSlide(title = 'Click to add title'): Slide {
  return {
    id: newSlideId(),
    background: '#ffffff',
    notes: '',
    shapes: [
      {
        id: newSlideId(),
        kind: 'text',
        x: 0.7,
        y: 0.5,
        w: 11.9,
        h: 1.1,
        rotation: 0,
        text: title,
        fontSize: 40,
        bold: true,
        italic: false,
        color: '#111111',
        fill: 'transparent',
        lineColor: 'transparent',
        align: 'left',
      },
      {
        id: newSlideId(),
        kind: 'text',
        x: 0.7,
        y: 1.9,
        w: 11.9,
        h: 4.5,
        rotation: 0,
        text: 'Click to add text',
        fontSize: 24,
        bold: false,
        italic: false,
        color: '#333333',
        fill: 'transparent',
        lineColor: 'transparent',
        align: 'left',
      },
    ],
  };
}

export function blankDeck(): SlideDeck {
  return {
    title: 'Untitled presentation',
    widthIn: 13.333,
    heightIn: 7.5,
    slides: [blankSlide('Untitled presentation')],
  };
}
