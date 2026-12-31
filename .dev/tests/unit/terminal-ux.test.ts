import { describe, expect, test } from 'bun:test';
import { isTerminalPanelId } from '@dockflow/lib/terminal-sessions/is-terminal-panel-id';
import { nextTerminalSessionId } from '@dockflow/lib/terminal-sessions/next-terminal-session-id';
import { terminalSessionNumber } from '@dockflow/lib/terminal-sessions/terminal-session-number';
import { applyShellIntegrationOsc } from '@dockflow/plugin-terminal/functions/apply-shell-integration-osc';
import {
  EMPTY_COMMAND_BLOCK_TRACKING,
  foldCommandBlock,
} from '@dockflow/plugin-terminal/functions/fold-command-block';
import { parseTerminalProfiles } from '@dockflow/plugin-terminal/functions/parse-terminal-profiles';
import {
  filterCommandHistory,
  parseCommandHistory,
  recordCommandHistory,
} from '@dockflow/plugin-terminal/functions/record-command-history';
import { resolveTerminalLaunch } from '@dockflow/plugin-terminal/functions/resolve-terminal-profile';
import { EMPTY_SHELL_INTEGRATION_STATE } from '@dockflow/plugin-terminal/functions/shell-integration-state';
import { terminalTabTitle } from '@dockflow/plugin-terminal/functions/terminal-tab-title';
import { trackCommandLine } from '@dockflow/plugin-terminal/functions/track-command-line';
import { unescapeOsc633Command } from '@dockflow/plugin-terminal/functions/unescape-osc633-command';
import { cwdBasename } from '../../../packages/lib/src/terminal-sessions/cwd-basename';
import { parseTerminalEnvParam } from '../../../packages/server/src/parse-terminal-env-param';
import { resolveTerminalCwd } from '../../../packages/server/src/resolve-terminal-cwd';

describe('terminal sessions (tabs/splits)', () => {
  test('panel ids classify and number', () => {
    expect(isTerminalPanelId('terminal')).toBe(true);
    expect(isTerminalPanelId('terminal:2')).toBe(true);
    expect(isTerminalPanelId('files')).toBe(false);
    expect(terminalSessionNumber('terminal')).toBe(1);
    expect(terminalSessionNumber('terminal:3')).toBe(3);
    expect(terminalSessionNumber('terminal:x')).toBeNull();
    expect(terminalSessionNumber('browser:1')).toBeNull();
  });

  test('next session id reuses the lowest free number', () => {
    expect(nextTerminalSessionId(['terminal'])).toBe('terminal:2');
    expect(nextTerminalSessionId(['terminal', 'terminal:2', 'terminal:4'])).toBe('terminal:3');
    expect(nextTerminalSessionId([])).toBe('terminal:2');
  });

  test('tab title carries cwd per terminal.tabTitle mode', () => {
    const base = { baseName: 'Terminal', sessionNumber: 2, cwd: '/home/user/work/' };
    expect(terminalTabTitle({ ...base, mode: 'name-cwd' })).toBe('Terminal 2 · work');
    expect(terminalTabTitle({ ...base, mode: 'name' })).toBe('Terminal 2');
    expect(terminalTabTitle({ ...base, mode: 'cwd' })).toBe('work');
    expect(terminalTabTitle({ ...base, cwd: null, mode: 'cwd' })).toBe('Terminal 2');
    expect(terminalTabTitle({ ...base, sessionNumber: 1, mode: 'junk' })).toBe('Terminal · work');
    expect(cwdBasename('/')).toBe('/');
  });
});

describe('terminal profiles cwd/env', () => {
  test('cwd= and env: tokens parse out of argv', () => {
    expect(
      parseTerminalProfiles(
        'work=/bin/zsh -l cwd=~/work env:EDITOR=vim env:FOO="a b"; plain=/bin/bash',
      ),
    ).toEqual([
      {
        name: 'work',
        path: '/bin/zsh',
        args: ['-l'],
        cwd: '~/work',
        env: { EDITOR: 'vim', FOO: 'a b' },
      },
      { name: 'plain', path: '/bin/bash', args: [], cwd: '', env: {} },
    ]);
  });

  test('launch resolution carries cwd/env, defaults empty', () => {
    const profiles = parseTerminalProfiles('work=/bin/zsh cwd=/tmp env:A=1');
    expect(resolveTerminalLaunch({ profiles, pickedProfile: 'work' })).toEqual({
      profileName: 'work',
      shell: '/bin/zsh',
      args: [],
      cwd: '/tmp',
      env: { A: '1' },
    });
    expect(resolveTerminalLaunch({ profiles })).toEqual({
      profileName: null,
      shell: '',
      args: [],
      cwd: '',
      env: {},
    });
  });

  test('env WS param validates keys, blocks loader injection', () => {
    expect(
      parseTerminalEnvParam('{"EDITOR":"vim","LD_PRELOAD":"/x.so","bad-key":"1","N":2}'),
    ).toEqual({ EDITOR: 'vim' });
    expect(parseTerminalEnvParam('not json')).toEqual({});
    expect(parseTerminalEnvParam(null)).toEqual({});
  });

  test('cwd resolves ~, relative and missing dirs against fallback', () => {
    expect(resolveTerminalCwd('/tmp', '/fallback')).toBe('/tmp');
    expect(resolveTerminalCwd('~', '/fallback')).toBe(process.env.HOME ?? '');
    expect(resolveTerminalCwd('/definitely/not/a/dir', '/fallback')).toBe('/fallback');
    expect(resolveTerminalCwd(null, '/fallback')).toBe('/fallback');
    expect(resolveTerminalCwd('relative-missing', '/tmp')).toBe('/tmp');
  });
});

describe('command history', () => {
  test('input tracker commits on Enter, edits with backspace/Ctrl+U/W', () => {
    let tracked = trackCommandLine('', 'git statu');
    tracked = trackCommandLine(tracked.line, 'x\x7fs\r');
    expect(tracked.committed).toEqual(['git status']);
    expect(tracked.line).toBe('');
    expect(trackCommandLine('', 'junk\x15ls\r').committed).toEqual(['ls']);
    expect(trackCommandLine('', 'git chekout main\x17status\r').committed).toEqual([
      'git chekout status',
    ]);
    expect(trackCommandLine('', '\x1b[A\r').committed).toEqual(['']);
    expect(trackCommandLine('', '\x1b[200~echo hi\x1b[201~\r').committed).toEqual(['echo hi']);
  });

  test('record dedupes, moves repeats to front, caps and parses', () => {
    let history = recordCommandHistory([], 'ls');
    history = recordCommandHistory(history, 'pwd');
    history = recordCommandHistory(history, 'ls');
    expect(history).toEqual(['ls', 'pwd']);
    expect(recordCommandHistory(history, 'ls')).toBe(history);
    expect(recordCommandHistory(history, '  ')).toBe(history);
    expect(parseCommandHistory('["ls", 3, ""]')).toEqual(['ls']);
    expect(parseCommandHistory('junk')).toEqual([]);
    expect(filterCommandHistory(['git status', 'ls -la'], 'git st')).toEqual(['git status']);
    expect(filterCommandHistory(['git status'], '')).toEqual(['git status']);
  });

  test('OSC 633 E unescapes the reported command', () => {
    expect(unescapeOsc633Command('echo a\\x3bb\\\\c')).toBe('echo a;b\\c');
    const state = applyShellIntegrationOsc(EMPTY_SHELL_INTEGRATION_STATE, 'E;git status');
    expect(state.lastCommand).toBe('git status');
  });
});

describe('command blocks', () => {
  test('prompt + command + finish folds into a block with output', () => {
    let state = foldCommandBlock(EMPTY_COMMAND_BLOCK_TRACKING, { type: 'prompt', line: 10 });
    state = foldCommandBlock(state, {
      type: 'command',
      command: 'ls',
      cwd: '/tmp',
      at: 1000,
    });
    // Tracker + OSC E double report keeps one pending block.
    state = foldCommandBlock(state, { type: 'command', command: 'ls', cwd: '/tmp', at: 1001 });
    state = foldCommandBlock(state, {
      type: 'finish',
      exitCode: 0,
      at: 1500,
      output: 'a.txt\nb.txt\n',
    });
    expect(state.blocks).toEqual([
      {
        id: 1,
        command: 'ls',
        cwd: '/tmp',
        exitCode: 0,
        startedAt: 1000,
        endedAt: 1500,
        startLine: 10,
        output: 'a.txt\nb.txt',
      },
    ]);
    expect(state.pending).toBeNull();
  });

  test('finish without a pending command creates no block', () => {
    const state = foldCommandBlock(EMPTY_COMMAND_BLOCK_TRACKING, {
      type: 'finish',
      exitCode: 0,
      at: 1,
      output: '',
    });
    expect(state.blocks).toEqual([]);
  });
});
