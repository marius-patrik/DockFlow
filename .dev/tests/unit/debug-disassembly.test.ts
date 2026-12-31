import { describe, expect, test } from 'bun:test';
import {
  disassemblyRows,
  disassemblyWindow,
  formatInstructionAddress,
  type InstructionBreakpoint,
  instructionBreakpointAddress,
  MAX_DISASSEMBLE_COUNT,
  normalizeDisassembly,
  parseInstructionAddress,
  planDisassemble,
  planSetInstructionBreakpoints,
  toggleInstructionBreakpoint,
  validateInstructionBreakpoints,
} from '../../../packages/client/src/lib/debug-disassembly';

const caps = { supportsDisassembleRequest: true, supportsInstructionBreakpoints: true };

const payload = {
  instructions: [
    {
      address: '0x1000',
      instructionBytes: '55',
      instruction: 'push rbp',
      symbol: 'main',
      location: { path: 'src/main.c' },
      line: 10,
    },
    { address: '0x1001', instructionBytes: '48 89 e5', instruction: 'mov rbp, rsp', line: 10 },
    { address: '4099', instruction: 'ret', presentationHint: 'invalid' },
  ],
};

describe('debug disassembly (PLAN 45)', () => {
  test('addresses parse hex and decimal, refuse junk and overflow', () => {
    expect(parseInstructionAddress('0x1000')).toBe(4096n);
    expect(parseInstructionAddress(' 4096 ')).toBe(4096n);
    expect(parseInstructionAddress('0xffffffffffffffff')).toBe((1n << 64n) - 1n);
    expect(parseInstructionAddress('0x10000000000000000')).toBeNull();
    expect(parseInstructionAddress('-1')).toBeNull();
    expect(parseInstructionAddress('main+4')).toBeNull();
    expect(parseInstructionAddress('')).toBeNull();
    expect(formatInstructionAddress(4096n, 8)).toBe('0x00001000');
    expect(formatInstructionAddress(255n)).toBe('0xff');
  });

  test('adapter payload normalises; junk entries drop with named issues', () => {
    const { instructions, issues } = normalizeDisassembly(payload);
    expect(issues).toEqual([]);
    expect(instructions.map((i) => i.addressValue)).toEqual([4096n, 4097n, 4099n]);
    expect(instructions[0]?.sourcePath).toBe('src/main.c');
    expect(instructions[0]?.line).toBe(10);
    expect(instructions[2]?.presentationHint).toBe('invalid');

    const junk = normalizeDisassembly({
      instructions: [
        'nope',
        { instruction: 'nop' },
        { address: 'zzz', instruction: 'nop' },
        { address: '0x10' },
        { address: '0x10', instruction: 'nop', line: 0, location: { sourceReference: -2 } },
        { address: '16', instruction: 'ret' },
      ],
    });
    expect(junk.instructions.map((i) => i.instruction)).toEqual(['nop']);
    expect(junk.issues.map((issue) => issue.code)).toEqual([
      'not-an-object',
      'missing-address',
      'invalid-address',
      'missing-instruction',
      'invalid-line',
      'invalid-source-reference',
      'duplicate-address',
    ]);
    expect(normalizeDisassembly(null).issues[0]?.code).toBe('not-a-list');
    expect(normalizeDisassembly({}).issues[0]?.code).toBe('not-a-list');
  });

  test('disassemble request plans only with declared support and sane bounds', () => {
    expect(
      planDisassemble(
        {
          memoryReference: '0x1000',
          instructionOffset: -4,
          instructionCount: 32,
          resolveSymbols: true,
        },
        caps,
      ),
    ).toEqual({
      ok: true,
      command: 'disassemble',
      arguments: {
        memoryReference: '0x1000',
        instructionOffset: -4,
        instructionCount: 32,
        resolveSymbols: true,
      },
    });
    expect(planDisassemble({ memoryReference: '0x1000', instructionCount: 1 }, {})).toMatchObject({
      ok: false,
      reason: 'unsupported',
    });
    expect(planDisassemble({ memoryReference: ' ', instructionCount: 1 }, caps)).toMatchObject({
      ok: false,
      reason: 'missing-memory-reference',
    });
    expect(
      planDisassemble(
        { memoryReference: '0x1000', instructionCount: MAX_DISASSEMBLE_COUNT + 1 },
        caps,
      ),
    ).toMatchObject({ ok: false, reason: 'invalid-instruction-count' });
    expect(
      planDisassemble({ memoryReference: '0x1000', instructionCount: 1, offset: 1.5 }, caps),
    ).toMatchObject({ ok: false, reason: 'invalid-offset' });
  });

  test('instruction breakpoints validate, plan enabled-only, refuse whole when invalid', () => {
    const bps: InstructionBreakpoint[] = [
      { id: 'a', instructionReference: '0x1000', enabled: true },
      { id: 'b', instructionReference: '0x1001', offset: 2, enabled: false },
      { id: 'c', instructionReference: '0x1010', enabled: true, condition: 'rax == 0' },
    ];
    expect(instructionBreakpointAddress(bps[1] as InstructionBreakpoint)).toBe(4099n);
    expect(validateInstructionBreakpoints(bps, caps).map((issue) => issue.code)).toEqual([
      'condition-unsupported',
    ]);
    expect(
      validateInstructionBreakpoints(bps, {
        ...caps,
        supportsConditionalInstructionBreakpoints: true,
      }),
    ).toEqual([]);
    expect(planSetInstructionBreakpoints(bps, caps)).toMatchObject({
      ok: false,
      reason: 'invalid',
    });

    const plan = planSetInstructionBreakpoints(bps.slice(0, 2), caps);
    expect(plan).toEqual({
      ok: true,
      command: 'setInstructionBreakpoints',
      arguments: { breakpoints: [{ instructionReference: '0x1000' }] },
      sentIds: ['a'],
    });
    expect(planSetInstructionBreakpoints(bps.slice(0, 2), {})).toMatchObject({
      ok: false,
      reason: 'unsupported',
    });
    expect(
      validateInstructionBreakpoints([
        { id: 'x', instructionReference: '0x10', enabled: true },
        { id: 'x', instructionReference: '16', enabled: true },
        { id: 'y', instructionReference: 'junk', enabled: true },
      ]).map((issue) => issue.code),
    ).toEqual(['duplicate-id', 'duplicate-address', 'invalid-address']);
  });

  test('gutter toggle adds and removes by address identity', () => {
    const added = toggleInstructionBreakpoint([], '4096', (address) => `ib-${address}`);
    expect(added.action).toBe('added');
    expect(added.breakpoints).toEqual([
      { id: 'ib-4096', instructionReference: '0x1000', enabled: true },
    ]);
    const removed = toggleInstructionBreakpoint(added.breakpoints, '0x1000', () => 'unused');
    expect(removed).toEqual({ breakpoints: [], action: 'removed' });
    expect(toggleInstructionBreakpoint([], 'junk', () => 'x')).toEqual({
      breakpoints: [],
      action: 'refused',
    });
  });

  test('rows resolve current instruction, breakpoint gutter and source label', () => {
    const { instructions } = normalizeDisassembly(payload);
    const rows = disassemblyRows(instructions, {
      currentAddress: '4097',
      breakpoints: [{ id: 'a', instructionReference: '0x1000', enabled: true }],
      showBytes: true,
    });
    expect(rows.map((row) => row.label)).toEqual([
      '0x1000  55  main: push rbp',
      '0x1001  48 89 e5  mov rbp, rsp',
      '0x1003  ret',
    ]);
    expect(rows.map((row) => row.isCurrent)).toEqual([false, true, false]);
    expect(rows.map((row) => row.hasBreakpoint)).toEqual([true, false, false]);
    expect(rows[0]?.breakpointEnabled).toBe(true);
    expect(rows[0]?.sourceLabel).toBe('src/main.c:10');
    expect(rows[2]?.presentationHint).toBe('invalid');
  });

  test('window centres on the current instruction and refuses absent addresses', () => {
    const { instructions } = normalizeDisassembly(payload);
    expect(disassemblyWindow(instructions, '0x1001', 1, 1)?.map((i) => i.address)).toEqual([
      '0x1000',
      '0x1001',
      '4099',
    ]);
    expect(disassemblyWindow(instructions, '0x1000', 5, 0)?.map((i) => i.address)).toEqual([
      '0x1000',
    ]);
    expect(disassemblyWindow(instructions, '0x2000', 1, 1)).toBeNull();
    expect(disassemblyWindow(instructions, 'junk', 1, 1)).toBeNull();
  });
});
