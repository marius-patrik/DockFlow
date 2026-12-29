/**
 * Parse `workflow_dispatch` inputs out of a workflow YAML file so the
 * Repository tab can render the manual-dispatch form GitHub shows.
 * Indentation-based subset parser (no YAML dependency): it understands
 * the `on.workflow_dispatch.inputs` mapping with description / required /
 * default / type / options per input, plus the scalar/list `on:` forms.
 */

export interface WorkflowDispatchInput {
  name: string;
  description: string;
  required: boolean;
  defaultValue: string;
  type: string;
  options: string[];
}

export interface WorkflowDispatch {
  dispatchable: boolean;
  inputs: WorkflowDispatchInput[];
}

const unquote = (value: string): string => {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  )
    return trimmed.slice(1, -1);
  return trimmed;
};

const indentOf = (line: string): number => line.length - line.trimStart().length;

/** Index of the `workflow_dispatch:` key line, or -1 when absent. */
function dispatchLine(lines: string[]): number {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();
    // `on: workflow_dispatch` / `on: [push, workflow_dispatch]`
    if (/^'?on'?:\s*\[?[^#]*\bworkflow_dispatch\b/.test(trimmed)) return i;
    if (/^workflow_dispatch:\s*(#.*)?$/.test(trimmed)) return i;
    if (/^workflow_dispatch:\s*\{/.test(trimmed)) return i;
  }
  return -1;
}

export function parseWorkflowDispatchInputs(yaml: string): WorkflowDispatch {
  const lines = yaml.split(/\r?\n/);
  const start = dispatchLine(lines);
  if (start === -1) return { dispatchable: false, inputs: [] };
  const startIndent = indentOf(lines[start] ?? '');

  // Find `inputs:` inside the workflow_dispatch block.
  let inputsLine = -1;
  let inputsIndent = 0;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = indentOf(line);
    if (indent <= startIndent) break;
    if (/^inputs:\s*(#.*)?$/.test(line.trim())) {
      inputsLine = i;
      inputsIndent = indent;
      break;
    }
  }
  if (inputsLine === -1) return { dispatchable: true, inputs: [] };

  const inputs: WorkflowDispatchInput[] = [];
  let current: WorkflowDispatchInput | null = null;
  let currentIndent = -1;
  let inOptions = false;
  let optionsIndent = -1;

  for (let i = inputsLine + 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = indentOf(line);
    if (indent <= inputsIndent) break;

    if (inOptions && trimmed.startsWith('- ') && indent >= optionsIndent) {
      current?.options.push(unquote(trimmed.slice(2)));
      continue;
    }
    inOptions = false;

    const keyMatch = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(trimmed);
    if (!keyMatch) continue;
    const [, key, rawValue = ''] = keyMatch;
    const value = rawValue.replace(/\s+#.*$/, '');

    if (current === null || indent <= currentIndent) {
      // A new input name at the shallowest level under `inputs:`.
      if (current === null) currentIndent = indent;
      if (indent === currentIndent) {
        current = {
          name: key ?? '',
          description: '',
          required: false,
          defaultValue: '',
          type: 'string',
          options: [],
        };
        inputs.push(current);
        continue;
      }
    }
    if (!current) continue;
    switch (key) {
      case 'description':
        current.description = unquote(value);
        break;
      case 'required':
        current.required = unquote(value).toLowerCase() === 'true';
        break;
      case 'default':
        current.defaultValue = unquote(value);
        break;
      case 'type':
        current.type = unquote(value) || 'string';
        break;
      case 'options': {
        if (value.startsWith('[')) {
          current.options = value
            .replace(/^\[|\]$/g, '')
            .split(',')
            .map((option) => unquote(option))
            .filter(Boolean);
        } else {
          inOptions = true;
          optionsIndent = indent;
        }
        break;
      }
      default:
        break;
    }
  }
  return { dispatchable: true, inputs };
}
