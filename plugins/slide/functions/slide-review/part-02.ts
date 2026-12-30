export interface EditorIssue {
  kind: 'spelling' | 'grammar' | 'clarity' | 'conciseness' | 'formality';
  slideIndex: number;
  message: string;
  excerpt: string;
}

export const FILLER = [
  'in order to',
  'due to the fact that',
  'a lot of',
  'very',
  'really',
  'just',
  'actually',
  'basically',
];

export const INFORMAL = [
  "don't",
  "can't",
  "won't",
  "it's",
  'gonna',
  'wanna',
  'yeah',
  'stuff',
  'things',
];
