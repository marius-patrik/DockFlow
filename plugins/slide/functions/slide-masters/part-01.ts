import type { SlidePlaceholderType } from '../slide-model';

export const PLACEHOLDER_TYPES: { id: SlidePlaceholderType; label: string }[] = [
  { id: 'title', label: 'Title' },
  { id: 'body', label: 'Body' },
  { id: 'content', label: 'Content' },
  { id: 'text', label: 'Text' },
  { id: 'picture', label: 'Picture' },
  { id: 'chart', label: 'Chart' },
  { id: 'table', label: 'Table' },
  { id: 'smartart', label: 'SmartArt' },
  { id: 'media', label: 'Media' },
  { id: 'onlineImage', label: 'Online image' },
  { id: 'date', label: 'Date' },
  { id: 'footer', label: 'Footer' },
  { id: 'slideNumber', label: 'Slide number' },
];

export const PROMPTS: Record<SlidePlaceholderType, string> = {
  title: 'Click to edit Master title style',
  body: 'Click to edit Master text styles',
  content: 'Click to add content',
  text: 'Click to add text',
  picture: 'Picture',
  chart: 'Chart',
  table: 'Table',
  smartart: 'SmartArt',
  media: 'Media',
  onlineImage: 'Online image',
  date: '<date/time>',
  footer: '<footer>',
  slideNumber: '<#> ',
};
export { backgroundStyle12 } from './background-style12';
export { ensureMasters } from './ensure-masters';
export { mapMaster } from './map-master';
export { propagateMaster } from './propagate-master';
