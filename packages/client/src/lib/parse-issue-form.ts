import {
  FIELD_TYPES,
  type GitHubTemplate,
  type TemplateField,
} from '@dockflow/plugin-forge/functions/github-thread-discovery';
import { splitList } from './github-thread-discovery-split-list';
import { unquote } from './github-thread-discovery-unquote';

/**
 * Parse a GitHub issue form (YAML subset): top-level name/description/
 * title/labels/assignees plus body items with type/id/attributes
 * (label/description/placeholder/options) and validations.required.
 * Block scalars (`|`, `>`) collect indented lines for markdown values.
 */
export function parseIssueForm(path: string, text: string): GitHubTemplate {
  const fallbackName =
    path
      .split('/')
      .pop()
      ?.replace(/\.(yml|yaml)$/i, '') ?? path;
  const template: GitHubTemplate = {
    path,
    name: fallbackName,
    description: '',
    title: '',
    labels: [],
    assignees: [],
    body: '',
    fields: [],
    form: true,
  };
  let field: TemplateField | null = null;
  let section: 'top' | 'body' | 'attributes' | 'options' | 'validations' = 'top';
  let topList: 'labels' | 'assignees' | null = null;
  let blockIndent = -1;
  let blockTarget: ((value: string) => void) | null = null;
  let blockLines: string[] = [];

  const flushBlock = () => {
    if (blockTarget) blockTarget(blockLines.join('\n').trim());
    blockTarget = null;
    blockLines = [];
    blockIndent = -1;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const indent = rawLine.length - rawLine.trimStart().length;
    const line = rawLine.trim();
    if (blockTarget) {
      if (line && indent <= blockIndent) flushBlock();
      else {
        blockLines.push(rawLine.slice(blockIndent + 2));
        continue;
      }
    }
    if (!line || line.startsWith('#')) continue;

    const item = line.match(/^-\s+type:\s*(\S+)\s*$/);
    if (indent <= 2 && item) {
      const type = (item[1] ?? '').toLowerCase();
      field = {
        id: '',
        type: FIELD_TYPES.has(type) ? (type as TemplateField['type']) : 'textarea',
        label: '',
        description: '',
        placeholder: '',
        required: false,
        options: [],
        multiple: false,
      };
      template.fields.push(field);
      section = 'body';
      continue;
    }
    if (indent === 0) {
      section = 'top';
      field = null;
      if (line === 'body:') {
        section = 'body';
        continue;
      }
    }
    const pair = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    const optionItem = line.match(/^-\s+(?:label:\s*)?(.*)$/);

    if (section === 'options' && field && optionItem && indent >= 6) {
      const value = unquote(optionItem[1] ?? '');
      if (value) field.options.push(value);
      continue;
    }
    if (section === 'top' && topList && optionItem && indent >= 2) {
      const value = unquote(optionItem[1] ?? '');
      if (value) template[topList].push(value);
      continue;
    }
    if (!pair?.[1]) continue;
    const key = pair[1].toLowerCase();
    const value = pair[2] ?? '';

    if (section === 'top' || !field) {
      topList = (key === 'labels' || key === 'assignees') && !value.trim() ? key : null;
      if (key === 'name') template.name = unquote(value) || template.name;
      else if (key === 'description') template.description = unquote(value);
      else if (key === 'title') template.title = unquote(value);
      else if (key === 'labels') template.labels = splitList(value);
      else if (key === 'assignees') template.assignees = splitList(value);
      continue;
    }
    if (key === 'attributes') section = 'attributes';
    else if (key === 'validations') section = 'validations';
    else if (key === 'options') {
      section = 'options';
      if (value.trim()) field.options.push(...splitList(value));
    } else if (key === 'id' && section === 'body') field.id = unquote(value);
    else if (key === 'required' && section === 'validations') {
      field.required = value.trim().toLowerCase() === 'true';
    } else if (key === 'multiple') field.multiple = value.trim().toLowerCase() === 'true';
    else if (['label', 'description', 'placeholder', 'value'].includes(key)) {
      const currentField = field;
      const assign = (textValue: string) => {
        if (key === 'label') currentField.label = textValue;
        else if (key === 'description') currentField.description = textValue;
        else if (key === 'placeholder') currentField.placeholder = textValue;
        else if (currentField.type === 'markdown') currentField.label = textValue;
        else currentField.placeholder = textValue;
      };
      if (value.trim() === '|' || value.trim() === '>') {
        blockIndent = indent;
        blockTarget = assign;
        blockLines = [];
      } else assign(unquote(value));
      if (section === 'options') section = 'attributes';
    }
  }
  flushBlock();
  for (const [index, entry] of template.fields.entries()) {
    if (!entry.id) entry.id = `field-${index + 1}`;
    if (!entry.label && entry.type !== 'markdown') entry.label = entry.id;
  }
  return template;
}
