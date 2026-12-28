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
        '- Open the Agent panel and ask about any of these files',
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
