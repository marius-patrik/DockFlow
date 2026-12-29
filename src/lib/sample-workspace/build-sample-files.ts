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
        '- `Tasks.csv` — try the Sheet / Database panels',
        '- `Sample chat — try me` in the Agent panel — ask about these files',
        '- `sample_tasks` table in the Database panel — real rows to edit',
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

/** Real database table seeded with the sample workspace (built-in connection). */
export const SAMPLE_TABLE = { schema: 'public', name: 'sample_tasks' } as const;
export const SAMPLE_CHAT_TITLE = 'Sample chat — try me';
export const SAMPLE_TABLE_ROWS: Record<string, string>[] = [
  { task: 'Sample task one', owner: 'You', status: 'todo' },
  { task: 'Sample task two', owner: 'You', status: 'doing' },
  { task: 'Sample task three', owner: 'You', status: 'done' },
];
