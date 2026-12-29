import { createSlideFromLayout, SLIDE_THEMES } from './slide-layouts';
import { type SlideDeck, type SlideLayout, slideDeckSchema } from './slide-model';

/** Built-in presentation templates (PowerPoint template gallery). */

export interface SlideTemplate {
  id: string;
  label: string;
  category: string;
  description: string;
  themeName: string;
  slides: { layout: SlideLayout; title: string; body?: string | undefined }[];
}

export const SLIDE_TEMPLATES: SlideTemplate[] = [
  {
    id: 'pitch',
    label: 'Startup pitch',
    category: 'Business',
    description: 'Problem, solution, market, traction, ask',
    themeName: 'Midnight',
    slides: [
      { layout: 'title', title: 'Company name', body: 'One-line pitch' },
      {
        layout: 'title-content',
        title: 'The problem',
        body: '• Who hurts\n• How often\n• What it costs',
      },
      { layout: 'title-content', title: 'Our solution', body: '• What we built\n• Why it wins' },
      { layout: 'two-content', title: 'Market', body: 'TAM / SAM / SOM' },
      { layout: 'title-content', title: 'Traction', body: '• Users\n• Revenue\n• Growth' },
      { layout: 'section', title: 'The ask' },
    ],
  },
  {
    id: 'quarterly-report',
    label: 'Quarterly report',
    category: 'Business',
    description: 'Highlights, metrics, risks, next quarter',
    themeName: 'Dockflow',
    slides: [
      { layout: 'title', title: 'Quarterly report', body: 'Team · Quarter' },
      { layout: 'title-content', title: 'Highlights', body: '• Shipped\n• Learned\n• Decided' },
      { layout: 'title-content', title: 'Metrics', body: 'Add a chart or table' },
      { layout: 'two-content', title: 'Risks and mitigations', body: 'Risk' },
      {
        layout: 'title-content',
        title: 'Next quarter',
        body: '• Priority 1\n• Priority 2\n• Priority 3',
      },
    ],
  },
  {
    id: 'lesson',
    label: 'Lesson',
    category: 'Education',
    description: 'Objectives, concept, practice, recap',
    themeName: 'Forest',
    slides: [
      { layout: 'title', title: 'Lesson title', body: 'Subject · Class' },
      { layout: 'title-content', title: 'Objectives', body: 'By the end you can…' },
      { layout: 'title-content', title: 'Key concept', body: 'Explain with an example' },
      { layout: 'two-content', title: 'Practice', body: 'Try it' },
      { layout: 'title-content', title: 'Recap', body: '• Remember\n• Homework' },
    ],
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    category: 'Creative',
    description: 'Work showcase with captions',
    themeName: 'Warm Paper',
    slides: [
      { layout: 'title', title: 'Your name', body: 'Portfolio' },
      { layout: 'picture-caption', title: 'Project one', body: 'What, role, result' },
      { layout: 'picture-caption', title: 'Project two', body: 'What, role, result' },
      { layout: 'section', title: 'Thank you' },
    ],
  },
  {
    id: 'project-kickoff',
    label: 'Project kickoff',
    category: 'Business',
    description: 'Goals, scope, timeline, owners',
    themeName: 'Plum',
    slides: [
      { layout: 'title', title: 'Project name', body: 'Kickoff' },
      { layout: 'title-content', title: 'Goals', body: '• Outcome\n• Success metric' },
      { layout: 'comparison', title: 'Scope', body: 'In scope' },
      { layout: 'title-content', title: 'Timeline', body: 'Milestone → date' },
      { layout: 'title-content', title: 'Owners', body: 'Name → responsibility' },
    ],
  },
  {
    id: 'photo-story',
    label: 'Photo story',
    category: 'Creative',
    description: 'Image-led narrative',
    themeName: 'Mono',
    slides: [
      { layout: 'title', title: 'Story title', body: 'Subtitle' },
      { layout: 'picture-caption', title: 'Opening', body: 'Caption' },
      { layout: 'picture-caption', title: 'Turning point', body: 'Caption' },
      { layout: 'section', title: 'Ending' },
    ],
  },
];

export function searchSlideTemplates(query = ''): SlideTemplate[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return SLIDE_TEMPLATES;
  return SLIDE_TEMPLATES.filter((t) =>
    `${t.label} ${t.category} ${t.description}`.toLowerCase().includes(needle),
  );
}

export function createDeckFromTemplate(templateId: string): SlideDeck {
  const template = SLIDE_TEMPLATES.find((t) => t.id === templateId);
  if (!template) throw new Error(`Unknown slide template: ${templateId}`);
  const theme = SLIDE_THEMES.find((t) => t.name === template.themeName) ?? SLIDE_THEMES[0]!;
  const base = { widthIn: 13.333, heightIn: 7.5, theme };
  const slides = template.slides.map((spec) => {
    const slide = createSlideFromLayout(spec.layout, base);
    let bodyUsed = false;
    return {
      ...slide,
      shapes: slide.shapes.map((shape) => {
        if (shape.role === 'title') return { ...shape, text: spec.title };
        if (shape.role === 'body' && spec.body && !bodyUsed) {
          bodyUsed = true;
          return { ...shape, text: spec.body };
        }
        return shape;
      }),
    };
  });
  return slideDeckSchema.parse({ title: template.label, theme, slides });
}
