import { describe, expect, test } from 'bun:test';
import {
  changedByteRanges,
  chunkReadOffsets,
  decodeMemoryData,
  decodeReadMemoryResponse,
  encodeMemoryData,
  formatMemoryAddress,
  MAX_MEMORY_TRANSFER,
  memoryRows,
  mergeMemoryInvalidations,
  parseHexBytes,
  parseMemoryAddress,
  planReadMemory,
  planWriteMemory,
} from '../../../packages/client/src/lib/debug-memory';

const readable = { supportsReadMemoryRequest: true };
const writable = { supportsWriteMemoryRequest: true };

describe('debug memory (PLAN 45)', () => {
  test('addresses parse hex/decimal exactly, refuse junk', () => {
    expect(parseMemoryAddress('0x7fff0000')).toBe(0x7fff0000n);
    expect(parseMemoryAddress(' 4096 ')).toBe(4096n);
    expect(parseMemoryAddress('0xffffffffffffffff')).toBe(18446744073709551615n);
    for (const bad of ['', '-1', '0x', '1.5', 'zz', '0x1g']) {
      expect(parseMemoryAddress(bad)).toBeNull();
    }
    expect(formatMemoryAddress(0xabn)).toBe('0x000000ab');
    expect(formatMemoryAddress(0x123456789n, 4)).toBe('0x123456789');
  });

  test('base64 round-trips every length; malformed refuses', () => {
    let seed = 42;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % 256;
    };
    for (let length = 0; length <= 65; length += 1) {
      const bytes = Array.from({ length }, next);
      expect(decodeMemoryData(encodeMemoryData(bytes))).toEqual(bytes);
    }
    expect(encodeMemoryData([0xde, 0xad, 0xbe, 0xef])).toBe('3q2+7w==');
    for (const bad of ['abc', 'ab=c', '====', 'a===', '####', 'YWI= ']) {
      expect(decodeMemoryData(bad)).toBeNull();
    }
  });

  test('hex input: separated, continuous, prefixed; odd/junk refuses', () => {
    expect(parseHexBytes('de ad be ef')).toEqual({
      ok: true,
      value: [0xde, 0xad, 0xbe, 0xef],
    });
    expect(parseHexBytes('0x00,0xff')).toEqual({ ok: true, value: [0, 255] });
    expect(parseHexBytes('abc')).toMatchObject({ ok: false, reason: 'invalid-hex' });
    expect(parseHexBytes('  ')).toMatchObject({ ok: false, reason: 'empty-write' });
  });

  test('read plan is capability-gated and range-bounded', () => {
    expect(planReadMemory({ memoryReference: 'heap', count: 16, capabilities: readable })).toEqual({
      ok: true,
      value: {
        command: 'readMemory',
        arguments: { memoryReference: 'heap', offset: 0, count: 16 },
      },
    });
    expect(planReadMemory({ memoryReference: 'heap', count: 16, capabilities: {} })).toMatchObject({
      ok: false,
      reason: 'read-memory-unsupported',
    });
    expect(
      planReadMemory({ memoryReference: ' ', count: 16, capabilities: readable }),
    ).toMatchObject({ ok: false, reason: 'missing-memory-reference' });
    expect(
      planReadMemory({
        memoryReference: 'heap',
        count: MAX_MEMORY_TRANSFER + 1,
        capabilities: readable,
      }),
    ).toMatchObject({ ok: false, reason: 'transfer-too-large' });
    expect(
      planReadMemory({
        memoryReference: 'heap',
        offset: 1.5,
        count: 16,
        capabilities: readable,
      }),
    ).toMatchObject({ ok: false, reason: 'invalid-offset' });
  });

  test('chunked reads cover the range exactly once', () => {
    expect(chunkReadOffsets(40, 16)).toEqual([
      { offset: 0, count: 16 },
      { offset: 16, count: 16 },
      { offset: 32, count: 8 },
    ]);
    expect(chunkReadOffsets(0, 16)).toEqual([]);
    expect(chunkReadOffsets(40, 0)).toEqual([]);
  });

  test('write plan encodes data, refuses empty/invalid/unsupported', () => {
    expect(
      planWriteMemory({
        memoryReference: 'heap',
        offset: -4,
        bytes: [1, 2, 3],
        allowPartial: true,
        capabilities: writable,
      }),
    ).toEqual({
      ok: true,
      value: {
        command: 'writeMemory',
        arguments: {
          memoryReference: 'heap',
          offset: -4,
          allowPartial: true,
          data: 'AQID',
        },
      },
    });
    expect(planWriteMemory({ memoryReference: 'h', bytes: [1], capabilities: {} })).toMatchObject({
      ok: false,
      reason: 'write-memory-unsupported',
    });
    expect(
      planWriteMemory({ memoryReference: 'h', bytes: [], capabilities: writable }),
    ).toMatchObject({ ok: false, reason: 'empty-write' });
    expect(
      planWriteMemory({ memoryReference: 'h', bytes: [256], capabilities: writable }),
    ).toMatchObject({ ok: false, reason: 'invalid-hex' });
  });

  test('read response: unreadable stays explicit, bad payloads refuse', () => {
    expect(
      decodeReadMemoryResponse({ address: '0x1000', unreadableBytes: 2, data: 'aGk=' }),
    ).toEqual({
      ok: true,
      value: { address: 0x1000n, bytes: [0x68, 0x69], unreadableBytes: 2 },
    });
    expect(decodeReadMemoryResponse({ address: '0x1000', unreadableBytes: 8 })).toEqual({
      ok: true,
      value: { address: 0x1000n, bytes: [], unreadableBytes: 8 },
    });
    expect(decodeReadMemoryResponse({ address: 'nope', data: 'aGk=' })).toMatchObject({
      ok: false,
      reason: 'invalid-address',
    });
    expect(decodeReadMemoryResponse({ address: '0x1', data: '!!!=' })).toMatchObject({
      ok: false,
      reason: 'invalid-base64',
    });
  });

  test('hex rows keep offsets truthful across unreadable bytes', () => {
    const rows = memoryRows(
      { address: 0x1000n, bytes: [0x48, 0x69, 0x00, 0x7f], unreadableBytes: 2 },
      4,
    );
    expect(rows).toEqual({
      ok: true,
      value: [
        { offset: 0, address: '0x00001000', hex: ['??', '??', '48', '69'], ascii: '??Hi' },
        { offset: 4, address: '0x00001004', hex: ['00', '7f'], ascii: '..' },
      ],
    });
    expect(memoryRows({ address: 0n, bytes: [], unreadableBytes: 0 }, 0)).toMatchObject({
      ok: false,
      reason: 'invalid-bytes-per-row',
    });
  });

  test('changed ranges coalesce; growth counts as change', () => {
    expect(changedByteRanges([1, 2, 3, 4], [1, 9, 9, 4, 5])).toEqual([
      { start: 1, end: 3 },
      { start: 4, end: 5 },
    ]);
    expect(changedByteRanges([1], [1])).toEqual([]);
  });

  test('memory events merge per reference, malformed dropped', () => {
    expect(
      mergeMemoryInvalidations(
        [
          { memoryReference: 'heap', offset: 16, count: 4 },
          { memoryReference: 'heap', offset: 0, count: 8 },
          { memoryReference: 'heap', offset: 8, count: 8 },
          { memoryReference: 'stack', offset: 0, count: 99 },
          { memoryReference: 'heap', offset: -1, count: 4 },
          { memoryReference: 'heap', offset: 64, count: 0 },
        ],
        'heap',
      ),
    ).toEqual([{ start: 0, end: 20 }]);
  });
});
