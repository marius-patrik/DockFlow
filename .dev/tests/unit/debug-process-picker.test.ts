import { describe, expect, test } from 'bun:test';
import {
  type DebugProcess,
  formatProcessMemory,
  isSystemProcess,
  parseUnixProcessList,
  parseWindowsProcessList,
  pickerProcesses,
  planAttachProcess,
  processMatchScore,
  processNameFromCommand,
  processPickerEntries,
  processTreeRows,
  validateProcesses,
} from '../../../packages/client/src/lib/debug-process-picker';

const processes: DebugProcess[] = [
  { pid: 1, ppid: 0, name: 'systemd', user: 'root' },
  { pid: 42, ppid: 1, name: '[kthreadd]', user: 'root' },
  {
    pid: 1200,
    ppid: 1,
    name: 'node',
    commandLine: 'node /srv/app/server.js --port 3000',
    user: 'patrik',
    cpuPercent: 12.5,
    memoryBytes: 128 * 1024 * 1024,
  },
  {
    pid: 1201,
    ppid: 1200,
    name: 'node',
    commandLine: 'node /srv/app/worker.js',
    user: 'patrik',
    cpuPercent: 2,
    memoryBytes: 64 * 1024 * 1024,
  },
  {
    pid: 900,
    ppid: 1,
    name: 'postgres',
    commandLine: '/usr/lib/postgresql/postgres -D /data',
    user: 'postgres',
    cpuPercent: 30,
    memoryBytes: 512 * 1024 * 1024,
  },
];

describe('debug process picker (PLAN 45)', () => {
  test('parses ps output with header, rss KiB to bytes, names from command', () => {
    const result = parseUnixProcessList(
      [
        '  PID  PPID USER     %CPU   RSS COMMAND',
        '    1     0 root      0.1  12000 /sbin/init',
        ' 1200     1 patrik   12.5 131072 node /srv/app/server.js',
        'garbage line here',
        ' 1200     1 patrik    1.0   1024 node duplicate.js',
      ].join('\n'),
    );
    expect(result.processes).toEqual([
      {
        pid: 1,
        ppid: 0,
        name: 'init',
        commandLine: '/sbin/init',
        user: 'root',
        cpuPercent: 0.1,
        memoryBytes: 12000 * 1024,
      },
      {
        pid: 1200,
        ppid: 1,
        name: 'node',
        commandLine: 'node /srv/app/server.js',
        user: 'patrik',
        cpuPercent: 12.5,
        memoryBytes: 128 * 1024 * 1024,
      },
    ]);
    expect(result.issues.map((issue) => issue.code)).toEqual(['malformed-line', 'duplicate-pid']);
  });

  test('parses tasklist CSV by header name, quoted fields and K memory', () => {
    const result = parseWindowsProcessList(
      [
        '"Image Name","PID","Session Name","Session#","Mem Usage","User Name"',
        '"node.exe","1200","Console","1","131,072 K","DESKTOP\\patrik"',
        '"Code.exe","2400","Console","1","524,288 K","DESKTOP\\patrik"',
      ].join('\r\n'),
    );
    expect(result.issues).toEqual([]);
    expect(result.processes).toEqual([
      { pid: 1200, name: 'node', user: 'DESKTOP\\patrik', memoryBytes: 128 * 1024 * 1024 },
      { pid: 2400, name: 'Code', user: 'DESKTOP\\patrik', memoryBytes: 512 * 1024 * 1024 },
    ]);
  });

  test('tasklist without the required header is a named refusal', () => {
    const result = parseWindowsProcessList('"Foo","Bar"\n"x","1"');
    expect(result.processes).toEqual([]);
    expect(result.issues.map((issue) => issue.code)).toEqual(['malformed-line']);
  });

  test('name derivation strips paths, quotes and Windows extensions', () => {
    expect(processNameFromCommand('"C:\\Program Files\\nodejs\\node.exe" app.js')).toBe('node');
    expect(processNameFromCommand('/usr/bin/python3 -m http.server')).toBe('python3');
    expect(processNameFromCommand('')).toBe('');
  });

  test('system processes are pid 0/1 and kernel threads', () => {
    expect(isSystemProcess({ pid: 0, name: 'swapper' })).toBe(true);
    expect(isSystemProcess({ pid: 1, name: 'systemd' })).toBe(true);
    expect(isSystemProcess({ pid: 42, name: '[kworker/0:1H]' })).toBe(true);
    expect(isSystemProcess({ pid: 1200, name: 'node' })).toBe(false);
  });

  test('picker hides system and excluded pids, name-ordered by default', () => {
    expect(pickerProcesses(processes, { excludePids: [900] }).map((p) => p.pid)).toEqual([
      1200, 1201,
    ]);
    expect(pickerProcesses(processes, { includeSystem: true }).map((p) => p.pid)).toEqual([
      42, 1200, 1201, 900, 1,
    ]);
  });

  test('query ranking: exact name, prefix, substring, pid, command line', () => {
    expect(processMatchScore(processes[2] as DebugProcess, 'node')).toBe(100);
    expect(processMatchScore(processes[2] as DebugProcess, 'nod')).toBe(80);
    expect(processMatchScore(processes[2] as DebugProcess, 'ode')).toBe(60);
    expect(processMatchScore(processes[2] as DebugProcess, '1200')).toBe(55);
    expect(processMatchScore(processes[2] as DebugProcess, 'server.js')).toBe(30);
    expect(processMatchScore(processes[2] as DebugProcess, 'zzz')).toBe(0);
    expect(pickerProcesses(processes, { query: 'node' }).map((p) => p.pid)).toEqual([1200, 1201]);
    expect(pickerProcesses(processes, { query: 'worker' }).map((p) => p.pid)).toEqual([1201]);
  });

  test('sorts by cpu and memory descending, user filter applies', () => {
    expect(pickerProcesses(processes, { sort: 'cpu' }).map((p) => p.pid)).toEqual([
      900, 1200, 1201,
    ]);
    expect(pickerProcesses(processes, { sort: 'memory' }).map((p) => p.pid)).toEqual([
      900, 1200, 1201,
    ]);
    expect(pickerProcesses(processes, { user: 'postgres' }).map((p) => p.pid)).toEqual([900]);
  });

  test('entries carry pid, user, cpu, memory and command detail', () => {
    expect(processPickerEntries(processes, { query: 'server' })).toEqual([
      {
        pid: 1200,
        label: 'node',
        description: 'pid 1200 · patrik · 12.5% CPU · 128.0 MB',
        detail: 'node /srv/app/server.js --port 3000',
        system: false,
      },
    ]);
    expect(formatProcessMemory(512)).toBe('512 B');
    expect(formatProcessMemory(1536)).toBe('1.5 KB');
    expect(formatProcessMemory(3 * 1024 * 1024 * 1024)).toBe('3.0 GB');
  });

  test('tree rows nest children under parents and survive ppid cycles', () => {
    const rows = processTreeRows(processes);
    expect(rows.map((row) => [row.process.pid, row.depth])).toEqual([
      [1, 0],
      [42, 1],
      [1200, 1],
      [1201, 2],
      [900, 1],
    ]);
    const cyclic: DebugProcess[] = [
      { pid: 10, ppid: 11, name: 'a' },
      { pid: 11, ppid: 10, name: 'b' },
      { pid: 12, ppid: 12, name: 'c' },
    ];
    expect(
      processTreeRows(cyclic)
        .map((row) => row.process.pid)
        .sort(),
    ).toEqual([10, 11, 12]);
  });

  test('property: tree rows contain every pid exactly once for random ppid graphs', () => {
    let seed = 123456789;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let round = 0; round < 25; round++) {
      const list: DebugProcess[] = Array.from({ length: 30 }, (_, index) => ({
        pid: index + 2,
        ppid: 2 + Math.floor(random() * 30),
        name: `p${index}`,
      }));
      const pids = processTreeRows(list).map((row) => row.process.pid);
      expect([...pids].sort((a, b) => a - b)).toEqual(list.map((p) => p.pid));
    }
  });

  test('validateProcesses names invalid, duplicate and nameless entries', () => {
    const issues = validateProcesses([
      { pid: 5, name: 'ok' },
      { pid: 5, name: 'again' },
      { pid: -3, name: 'bad' },
      { pid: 7, name: '' },
    ]);
    expect(issues.map((issue) => issue.code)).toEqual([
      'duplicate-pid',
      'invalid-pid',
      'missing-name',
    ]);
  });

  test('numeric processId resolves only to a running, non-excluded process', () => {
    const resolved = planAttachProcess(1200, processes);
    expect(resolved.kind).toBe('resolved');
    if (resolved.kind === 'resolved') expect(resolved.process.name).toBe('node');
    expect(planAttachProcess('900', processes).kind).toBe('resolved');
    const missing = planAttachProcess(7777, processes);
    expect(missing.kind).toBe('refused');
    if (missing.kind === 'refused') {
      expect(missing.issues.map((issue) => issue.code)).toEqual(['process-not-found']);
    }
    expect(planAttachProcess(1200, processes, { excludePids: [1200] }).kind).toBe('refused');
    expect(planAttachProcess(0, processes).kind).toBe('refused');
    expect(planAttachProcess(1.5, processes).kind).toBe('refused');
  });

  test('pickProcess variable yields picker entries, then resolves the pick', () => {
    const pick = planAttachProcess('$' + '{command:pickProcess}', processes, {
      excludePids: [900],
    });
    expect(pick.kind).toBe('pick');
    if (pick.kind === 'pick') {
      expect(pick.entries.map((entry) => entry.pid)).toEqual([1200, 1201]);
    }
    const picked = planAttachProcess('$' + '{command:pickProcess}', processes, { pickedPid: 1201 });
    expect(picked.kind).toBe('resolved');
    if (picked.kind === 'resolved') expect(picked.pid).toBe(1201);
    expect(
      planAttachProcess('$' + '{command:pickProcess}', processes, { pickedPid: 7777 }).kind,
    ).toBe('refused');
  });

  test('unknown command variables and junk processId values are named refusals', () => {
    const unknown = planAttachProcess('$' + '{command:pickNodeProcess}', processes);
    expect(unknown.kind).toBe('refused');
    if (unknown.kind === 'refused') {
      expect(unknown.issues.map((issue) => issue.code)).toEqual(['unknown-command-variable']);
    }
    for (const junk of [undefined, null, true, '', 'node', {}]) {
      const plan = planAttachProcess(junk, processes);
      expect(plan.kind).toBe('refused');
      if (plan.kind === 'refused') {
        expect(plan.issues.map((issue) => issue.code)).toEqual(['invalid-process-id']);
      }
    }
  });
});
