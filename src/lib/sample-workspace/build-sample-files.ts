export const SAMPLE_WORKSPACE_DIR = 'Sample workspace';

export interface SampleFile {
  path: string;
  content: string;
}

/**
 * Clearly labelled demo content (UX §1 sample workspace): every file
 * lives under one folder so deleting the sample is one action, and
 * each file names itself as sample content in its first line.
 */
export function buildSampleFiles(): SampleFile[] {
  const dir = SAMPLE_WORKSPACE_DIR;
  return [
    {
      path: `${dir}/README.md`,
      content: [
        '# Sample workspace',
        '',
        'This folder is sample content from Dockflow — safe to edit,',
        'and safe to delete in one click from the welcome screen.',
        '',
        '- `Welcome.md` — try the Document editor',
        '- `Flow.mmd` — try the Diagram panel',
        '- `Tasks.csv` — try the Sheet panel',
        '- `sample_tasks` table — try the Database panel',
        '- “Sample chat” — try the Agent panel',
        '',
      ].join('\n'),
    },
    {
      path: `${dir}/Welcome.md`,
      content: [
        '# Welcome (sample document)',
        '',
        'Sample content. Type here, format with the toolbar, then',
        'save with the File menu — nothing here matters.',
        '',
        '## Things to try',
        '',
        '1. Make this line **bold**',
        '2. Add a heading',
        '3. Export from the File menu',
        '',
      ].join('\n'),
    },
    {
      path: `${dir}/Flow.mmd`,
      content: [
        '%% Sample diagram — edit me',
        'flowchart LR',
        '  Idea --> Draft --> Review --> Done',
        '  Review --> Draft',
        '',
      ].join('\n'),
    },
    {
      path: `${dir}/Tasks.csv`,
      content: [
        'task,owner,status',
        'Sample task one,You,todo',
        'Sample task two,You,doing',
        'Sample task three,You,done',
        '',
      ].join('\n'),
    },
  ];
}

/** Seeded demo chat + real database table (UX §1): created and deleted
 * together with the sample folder, so every panel can be tried. */
export const SAMPLE_TABLE = 'sample_tasks';
export const SAMPLE_TABLE_SCHEMA = 'public';
export const SAMPLE_CHAT_TITLE = 'Sample chat — try the Agent panel';
export const SAMPLE_CHAT_MESSAGES = [
  {
    role: 'user' as const,
    text: 'Sample chat: what can I try in Dockflow first?',
  },
  {
    role: 'assistant' as const,
    text: 'Sample answer: open Welcome.md in the Document editor, Flow.mmd in Diagram, and the sample_tasks table in Database — then ask me about any of them. Delete the whole sample in one click from the welcome screen.',
  },
];
export const SAMPLE_TABLE_ROWS = [
  { task: 'Sample task one', owner: 'You', status: 'todo' },
  { task: 'Sample task two', owner: 'You', status: 'doing' },
  { task: 'Sample task three', owner: 'You', status: 'done' },
];

export interface SampleMarker {
  dir: string;
  conversationId: number | null;
  table: string | null;
}

export function serializeSampleMarker(marker: SampleMarker): string {
  return JSON.stringify(marker);
}

/** Legacy marker was the bare folder name; both shapes parse. */
export function parseSampleMarker(raw: string | null): SampleMarker | null {
  if (!raw) return null;
  if (raw === SAMPLE_WORKSPACE_DIR)
    return { dir: SAMPLE_WORKSPACE_DIR, conversationId: null, table: null };
  try {
    const parsed = JSON.parse(raw) as Partial<SampleMarker>;
    if (parsed.dir !== SAMPLE_WORKSPACE_DIR) return null;
    return {
      dir: SAMPLE_WORKSPACE_DIR,
      conversationId: typeof parsed.conversationId === 'number' ? parsed.conversationId : null,
      table: typeof parsed.table === 'string' ? parsed.table : null,
    };
  } catch {
    return null;
  }
}
