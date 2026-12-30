type SmartArtCategory =
  'list' | 'process' | 'cycle' | 'hierarchy' | 'relationship' | 'matrix' | 'pyramid' | 'picture';

interface SmartArtLayout {
  id: string;
  title: string;
  category: SmartArtCategory;
  defaultItems: string[];
}

const SMARTART_LAYOUTS: SmartArtLayout[] = [
  {
    id: 'basic-list',
    title: 'Basic List',
    category: 'list',
    defaultItems: ['First', 'Second', 'Third'],
  },
  {
    id: 'vertical-list',
    title: 'Vertical Box List',
    category: 'list',
    defaultItems: ['Point one', 'Point two', 'Point three', 'Point four'],
  },
  {
    id: 'basic-process',
    title: 'Basic Process',
    category: 'process',
    defaultItems: ['Plan', 'Build', 'Test', 'Ship'],
  },
  {
    id: 'chevron-process',
    title: 'Chevron Process',
    category: 'process',
    defaultItems: ['Discover', 'Design', 'Deliver'],
  },
  {
    id: 'basic-cycle',
    title: 'Basic Cycle',
    category: 'cycle',
    defaultItems: ['Plan', 'Do', 'Check', 'Act'],
  },
  {
    id: 'segmented-cycle',
    title: 'Segmented Cycle',
    category: 'cycle',
    defaultItems: ['Input', 'Process', 'Output', 'Feedback', 'Improve'],
  },
  {
    id: 'org-chart',
    title: 'Organisation Chart',
    category: 'hierarchy',
    defaultItems: ['Director', 'Engineering', 'Design', 'Operations'],
  },
  {
    id: 'hierarchy-list',
    title: 'Hierarchy List',
    category: 'hierarchy',
    defaultItems: ['Company', 'Team A', 'Team B', 'Team C'],
  },
  {
    id: 'radial',
    title: 'Radial Relationship',
    category: 'relationship',
    defaultItems: ['Core', 'Sales', 'Support', 'Product', 'Brand'],
  },
  {
    id: 'converging',
    title: 'Converging Arrows',
    category: 'relationship',
    defaultItems: ['Goal', 'People', 'Process', 'Tools'],
  },
  {
    id: 'basic-matrix',
    title: 'Basic Matrix',
    category: 'matrix',
    defaultItems: ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'],
  },
  {
    id: 'grid-matrix',
    title: 'Grid Matrix',
    category: 'matrix',
    defaultItems: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'],
  },
  {
    id: 'basic-pyramid',
    title: 'Basic Pyramid',
    category: 'pyramid',
    defaultItems: ['Vision', 'Strategy', 'Tactics', 'Execution'],
  },
  {
    id: 'inverted-pyramid',
    title: 'Inverted Pyramid',
    category: 'pyramid',
    defaultItems: ['Awareness', 'Interest', 'Desire', 'Action'],
  },
  {
    id: 'picture-list',
    title: 'Picture List',
    category: 'picture',
    defaultItems: ['Place', 'People', 'Product'],
  },
  {
    id: 'picture-process',
    title: 'Picture Process',
    category: 'picture',
    defaultItems: ['Before', 'During', 'After'],
  },
];

export function smartArtLayout(id: string): SmartArtLayout | null {
  return SMARTART_LAYOUTS.find((l) => l.id === id) ?? null;
}
