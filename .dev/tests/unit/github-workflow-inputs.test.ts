import { describe, expect, test } from 'bun:test';
import { parseWorkflowDispatchInputs } from '../../../plugins/forge/functions/github-workflow-inputs';

describe('parseWorkflowDispatchInputs', () => {
  test('parses inputs with types, defaults and options', () => {
    const result = parseWorkflowDispatchInputs(`
name: Release
on:
  workflow_dispatch:
    inputs:
      version:
        description: Version to release
        required: true
        type: string
      channel:
        description: 'Release channel'
        required: false
        default: stable
        type: choice
        options:
          - stable
          - beta
      dry-run:
        type: boolean
        default: 'true'
jobs:
  build:
    runs-on: ubuntu-latest
`);
    expect(result.dispatchable).toBe(true);
    expect(result.inputs).toEqual([
      {
        name: 'version',
        description: 'Version to release',
        required: true,
        defaultValue: '',
        type: 'string',
        options: [],
      },
      {
        name: 'channel',
        description: 'Release channel',
        required: false,
        defaultValue: 'stable',
        type: 'choice',
        options: ['stable', 'beta'],
      },
      {
        name: 'dry-run',
        description: '',
        required: false,
        defaultValue: 'true',
        type: 'boolean',
        options: [],
      },
    ]);
  });

  test('dispatchable without inputs, scalar and list on forms', () => {
    expect(parseWorkflowDispatchInputs('on: workflow_dispatch\njobs: {}')).toEqual({
      dispatchable: true,
      inputs: [],
    });
    expect(parseWorkflowDispatchInputs('on: [push, workflow_dispatch]')).toEqual({
      dispatchable: true,
      inputs: [],
    });
    expect(
      parseWorkflowDispatchInputs('on:\n  workflow_dispatch:\njobs:\n  a:\n    runs-on: x'),
    ).toEqual({ dispatchable: true, inputs: [] });
  });

  test('not dispatchable when trigger absent', () => {
    expect(parseWorkflowDispatchInputs('on:\n  push:\n    branches: [main]')).toEqual({
      dispatchable: false,
      inputs: [],
    });
  });

  test('inline options list', () => {
    const result = parseWorkflowDispatchInputs(`
on:
  workflow_dispatch:
    inputs:
      env:
        type: choice
        options: [dev, prod]
`);
    expect(result.inputs[0]?.options).toEqual(['dev', 'prod']);
  });
});
