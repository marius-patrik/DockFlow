import { describe, expect, test } from 'bun:test';
import { boardGroupField } from '../../../packages/client/src/lib/board-group-field';
import { filterProjectItems } from '../../../packages/client/src/lib/filter-project-items';
import type { ProjectField, ProjectItem } from '../../../packages/client/src/lib/github-projects';
import { groupItemsBySingleSelect } from '../../../packages/client/src/lib/group-items-by-single-select';
import { parseSingleSelectOptions } from '../../../packages/client/src/lib/parse-single-select-options';
import { projectProgress } from '../../../packages/client/src/lib/project-progress';
import { roadmapBuckets } from '../../../packages/client/src/lib/roadmap-buckets';
import { roadmapField } from '../../../packages/client/src/lib/roadmap-field';

const status: ProjectField = {
  id: 'F1',
  name: 'Status',
  dataType: 'SINGLE_SELECT',
  options: [
    { id: 'todo', name: 'Todo', color: 'GRAY', description: '' },
    { id: 'doing', name: 'In Progress', color: 'YELLOW', description: '' },
    { id: 'done', name: 'Done', color: 'GREEN', description: '' },
  ],
  iterations: [],
};
const due: ProjectField = {
  id: 'F2',
  name: 'Due',
  dataType: 'DATE',
  options: [],
  iterations: [],
};
const sprint: ProjectField = {
  id: 'F3',
  name: 'Sprint',
  dataType: 'ITERATION',
  options: [],
  iterations: [
    { id: 'i1', title: 'Sprint 1', startDate: '2026-12-01', duration: 14 },
    { id: 'i2', title: 'Sprint 2', startDate: '2026-12-15', duration: 14 },
  ],
};

function item(
  id: string,
  title: string,
  values: Array<[ProjectField, Partial<ProjectItem['fieldValues'][number]>]>,
  state = 'open',
): ProjectItem {
  return {
    id,
    type: 'ISSUE',
    isArchived: false,
    content: {
      kind: 'issue',
      contentId: `C-${id}`,
      title,
      body: '',
      number: 1,
      state,
      repo: 'acme/app',
      url: '',
      assignees: [{ login: 'username', avatarUrl: '' }],
      labels: [{ name: 'bug', color: 'red' }],
    },
    fieldValues: values.map(([field, value]) => ({
      fieldId: field.id,
      fieldName: field.name,
      dataType: field.dataType,
      display: '',
      text: null,
      number: null,
      date: null,
      optionId: null,
      iterationId: null,
      ...value,
    })),
  };
}

const items = [
  item('1', 'Fix přihlášení', [
    [status, { optionId: 'todo', display: 'Todo' }],
    [due, { date: '2027-01-15', display: '2027-01-15' }],
    [sprint, { iterationId: 'i2', display: 'Sprint 2' }],
  ]),
  item('2', 'Ship board', [
    [status, { optionId: 'done', display: 'Done' }],
    [due, { date: '2026-12-20', display: '2026-12-20' }],
    [sprint, { iterationId: 'i1', display: 'Sprint 1' }],
  ]),
  item('3', 'Untriaged', []),
  item('4', 'Old issue', [[status, { optionId: 'doing', display: 'In Progress' }]], 'closed'),
];

describe('github projects helpers', () => {
  test('parses single-select options with descriptions, dedupe and colours', () => {
    const options = parseSingleSelectOptions('Todo\nDoing | started\ntodo\n\nDone');
    expect(options.map((option) => option.name)).toEqual(['Todo', 'Doing', 'Done']);
    expect(options[1]?.description).toBe('started');
    expect(new Set(options.map((option) => option.color)).size).toBe(3);
  });

  test('groups board columns in option order with a No value column', () => {
    const columns = groupItemsBySingleSelect(items, status);
    expect(columns.map((column) => [column.label, column.items.length])).toEqual([
      ['Todo', 1],
      ['In Progress', 1],
      ['Done', 1],
      ['No value', 1],
    ]);
    expect(groupItemsBySingleSelect(items, null)).toHaveLength(1);
  });

  test('roadmap buckets by iteration order, then month, undated last', () => {
    expect(roadmapBuckets(items, sprint).map((bucket) => bucket.label)).toEqual([
      'Sprint 1',
      'Sprint 2',
      'No date',
    ]);
    expect(roadmapBuckets(items, due).map((bucket) => bucket.label)).toEqual([
      '2026-12',
      '2027-01',
      'No date',
    ]);
  });

  test('filters diacritics-insensitively across fields and labels', () => {
    expect(filterProjectItems(items, 'prihlaseni').map((entry) => entry.id)).toEqual(['1']);
    expect(filterProjectItems(items, 'bug done').map((entry) => entry.id)).toEqual(['2']);
    expect(filterProjectItems(items, '')).toHaveLength(4);
  });

  test('progress counts Done status and closed content', () => {
    expect(projectProgress(items, status)).toEqual({ done: 2, total: 4, percent: 50 });
    expect(projectProgress([], status).percent).toBe(0);
  });

  test('picks Status for board and iteration for roadmap', () => {
    expect(boardGroupField([due, status])?.id).toBe('F1');
    expect(roadmapField([due, sprint])?.id).toBe('F3');
    expect(roadmapField([status])).toBeNull();
  });
});
