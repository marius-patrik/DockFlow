import { describe, expect, test } from 'bun:test';
import { dvdSelectedCells } from '../../../packages/client/src/lib/dvd-selected-cells';
import { dvdTitlePlan } from '../../../packages/client/src/lib/dvd-title-plan';
import { formatDiscTime } from '../../../packages/client/src/lib/format-disc-time';
import { mplsChapters } from '../../../packages/client/src/lib/mpls-chapters';
import { mplsPlaybackPlan } from '../../../packages/client/src/lib/mpls-playback-plan';
import { parseDvdBcdTime } from '../../../packages/client/src/lib/parse-dvd-bcd-time';
import { parseDvdVmgIfo } from '../../../packages/client/src/lib/parse-dvd-vmg-ifo';
import { parseDvdVtsIfo } from '../../../packages/client/src/lib/parse-dvd-vts-ifo';
import { parseMpls } from '../../../packages/client/src/lib/parse-mpls';

// ------------------------------------------------------------ fixtures ----

const be16 = (b: Uint8Array, o: number, v: number) => {
  b[o] = (v >> 8) & 0xff;
  b[o + 1] = v & 0xff;
};
const be32 = (b: Uint8Array, o: number, v: number) => {
  b[o] = (v >>> 24) & 0xff;
  b[o + 1] = (v >>> 16) & 0xff;
  b[o + 2] = (v >>> 8) & 0xff;
  b[o + 3] = v & 0xff;
};
const putAscii = (b: Uint8Array, o: number, s: string) => {
  [...s].forEach((c, i) => {
    b[o + i] = c.charCodeAt(0);
  });
};

/** MPLS: PlayItem 00002 (10s..70s), multi-angle PlayItem 00001/00003
 * (0..30s), one subpath, entry marks at both items. Playlist order
 * deliberately differs from clip file order. */
function mplsFixture(): Uint8Array {
  const b = new Uint8Array(1024);
  putAscii(b, 0, 'MPLS');
  putAscii(b, 4, '0200');
  const playlistStart = 0x3a;
  // PlayItems
  const item = (at: number, clip: string, inSec: number, outSec: number, angles: string[]) => {
    const multi = angles.length > 0;
    const length = 32 + (multi ? 2 + angles.length * 10 : 0) + 4; // + STN stub
    be16(b, at, length);
    putAscii(b, at + 2, clip);
    putAscii(b, at + 7, 'M2TS');
    be16(b, at + 11, (multi ? 0x0010 : 0) | 1); // multi-angle bit + connection 1
    b[at + 13] = 0; // ref_to_stc_id
    be32(b, at + 14, inSec * 45_000);
    be32(b, at + 18, outSec * 45_000);
    b[at + 31] = 0; // still mode
    if (multi) {
      b[at + 34] = angles.length + 1;
      b[at + 35] = 0;
      angles.forEach((angleClip, i) => {
        putAscii(b, at + 36 + i * 10, angleClip);
        putAscii(b, at + 41 + i * 10, 'M2TS');
      });
    }
    return at + 2 + length;
  };
  let at = playlistStart + 10;
  at = item(at, '00002', 10, 70, []);
  at = item(at, '00001', 0, 30, ['00003']);
  // SubPath: type 2 (IG), repeat, one SubPlayItem synced to item 0.
  const subStart = at;
  const subItemLength = 26;
  be16(b, subStart, 5 + 2 + subItemLength);
  b[subStart + 3] = 2;
  be16(b, subStart + 4, 1); // repeat
  b[subStart + 6] = 1;
  const subItem = subStart + 7;
  be16(b, subItem, subItemLength);
  putAscii(b, subItem + 2, '00009');
  putAscii(b, subItem + 7, 'M2TS');
  be32(b, subItem + 14, 0);
  be32(b, subItem + 18, 60 * 45_000);
  be16(b, subItem + 22, 0);
  be32(b, subItem + 24, 10 * 45_000);
  at = subStart + 2 + (5 + 2 + subItemLength);
  // Playlist header
  be32(b, playlistStart, at - playlistStart - 4);
  be16(b, playlistStart + 6, 2);
  be16(b, playlistStart + 8, 1);
  // Marks
  const markStart = at;
  be32(b, markStart, 2 + 2 * 14);
  be16(b, markStart + 4, 2);
  const mark = (i: number, itemIndex: number, timeSec: number) => {
    const entry = markStart + 6 + i * 14;
    b[entry + 1] = 1; // entry mark
    be16(b, entry + 2, itemIndex);
    be32(b, entry + 4, timeSec * 45_000);
    be16(b, entry + 8, 0xffff);
    be32(b, entry + 10, 0);
  };
  mark(0, 0, 10);
  mark(1, 1, 15);
  be32(b, 8, playlistStart);
  be32(b, 12, markStart);
  be32(b, 0x28, 14);
  b[0x2d] = 1; // standard play
  return b;
}

const bcdByte = (v: number) => ((Math.floor(v / 10) % 10) << 4) | (v % 10);
const putBcdTime = (b: Uint8Array, o: number, sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  b[o] = bcdByte(h);
  b[o + 1] = bcdByte(m);
  b[o + 2] = bcdByte(s);
  b[o + 3] = 0x40; // 25 fps, 0 frames
};

/** VMG IFO: region 2 only (mask 0xFD), one title set, two titles —
 * title 1 multi-angle (2 angles, 3 chapters), title 2 plain. */
function vmgFixture(): Uint8Array {
  const b = new Uint8Array(2048 * 4);
  putAscii(b, 0, 'DVDVIDEO-VMG');
  b[0x23] = 0xfd;
  be16(b, 0x3e, 1);
  be32(b, 0xc4, 1); // TT_SRPT at sector 1
  const tt = 2048;
  be16(b, tt, 2);
  be32(b, tt + 4, 8 + 2 * 12 - 1);
  const title = (i: number, angles: number, chapters: number, vtsTtn: number) => {
    const entry = tt + 8 + i * 12;
    b[entry] = 0x3c;
    b[entry + 1] = angles;
    be16(b, entry + 2, chapters);
    be16(b, entry + 4, 0);
    b[entry + 6] = 1; // VTS 1
    b[entry + 7] = vtsTtn;
    be32(b, entry + 8, 100);
  };
  title(0, 2, 3, 1);
  title(1, 1, 1, 2);
  return b;
}

/** VTS IFO: PAL 16:9, EN AC-3 5.1 + DE DTS audio, EN forced subs.
 * Title 1 → PGC 1 (3 programs; cells: 60s, angle block 30s/30s,
 * 45s), title 2 → PGC 2 (one 20s cell). */
function vtsFixture(): Uint8Array {
  const b = new Uint8Array(2048 * 6);
  putAscii(b, 0, 'DVDVIDEO-VTS');
  be32(b, 0xc8, 1); // VTS_PTT_SRPT sector 1
  be32(b, 0xcc, 2); // VTS_PGCIT sector 2
  b[0x200] = 0b01_01_11_00; // MPEG-2, PAL, 16:9
  be16(b, 0x202, 2);
  // Audio 1: AC-3 (0), language type 1, 6 channels, en, normal
  b[0x204] = 0b000_0_01_00;
  b[0x205] = 5;
  putAscii(b, 0x206, 'en');
  b[0x209] = 1;
  // Audio 2: DTS (6), language type 1, 6 channels, de, director's
  b[0x20c] = 0b110_0_01_00;
  b[0x20d] = 5;
  putAscii(b, 0x20e, 'de');
  b[0x211] = 3;
  be16(b, 0x254, 1);
  b[0x256] = 0b000_000_01;
  putAscii(b, 0x258, 'en');
  b[0x25b] = 9; // forced
  // PTT_SRPT: 2 titles; title 1 chapters (PGC1 prog1..3), title 2 (PGC2 prog1)
  const ptt = 2048;
  be16(b, ptt, 2);
  const title1At = 8 + 2 * 4;
  const title2At = title1At + 3 * 4;
  be32(b, ptt + 4, title2At + 4 - 1);
  be32(b, ptt + 8, title1At);
  be32(b, ptt + 12, title2At);
  const chapter = (at: number, pgc: number, program: number) => {
    be16(b, ptt + at, pgc);
    be16(b, ptt + at + 2, program);
  };
  chapter(title1At, 1, 1);
  chapter(title1At + 4, 1, 2);
  chapter(title1At + 8, 1, 3);
  chapter(title2At, 2, 1);
  // PGCIT: 2 PGCs
  const pgcit = 2048 * 2;
  be16(b, pgcit, 2);
  const pgc1At = 8 + 2 * 8;
  const pgc = (
    at: number,
    programs: number[],
    cells: Array<{ category: number; sec: number; first: number; last: number }>,
  ) => {
    const start = pgcit + at;
    b[start + 2] = programs.length;
    b[start + 3] = cells.length;
    putBcdTime(
      b,
      start + 4,
      cells
        .filter((c) => c.category >> 6 !== 2 && c.category >> 6 !== 3)
        .reduce((s, c) => s + c.sec, 0) +
        (cells.some((c) => c.category >> 6 === 3)
          ? cells.find((c) => c.category >> 6 === 1)!.sec
          : 0),
    );
    const programMapAt = 0xec;
    const cellAt = programMapAt + programs.length;
    be16(b, start + 0xe6, programMapAt);
    be16(b, start + 0xe8, cellAt);
    programs.forEach((cell, i) => {
      b[start + programMapAt + i] = cell;
    });
    cells.forEach((cell, i) => {
      const entry = start + cellAt + i * 24;
      b[entry] = cell.category;
      putBcdTime(b, entry + 4, cell.sec);
      be32(b, entry + 8, cell.first);
      be32(b, entry + 20, cell.last);
    });
    return at + cellAt + cells.length * 24;
  };
  // PGC1 cells: plain 60s; angle block (mode1/type1, mode3/type1) 30s
  // each interleaved; plain 45s. Programs start at cells 1, 2, 4.
  const pgc2At = pgc(
    pgc1At,
    [1, 2, 4],
    [
      { category: 0, sec: 60, first: 0, last: 999 },
      { category: (1 << 6) | (1 << 4) | 0x04 | 0x01, sec: 30, first: 1000, last: 1999 },
      { category: (3 << 6) | (1 << 4) | 0x04 | 0x01, sec: 30, first: 1000, last: 1999 },
      { category: 0, sec: 45, first: 2000, last: 2999 },
    ],
  );
  pgc(pgc2At, [1], [{ category: 0, sec: 20, first: 3000, last: 3499 }]);
  be32(b, pgcit + 8 + 4, pgc1At);
  be32(b, pgcit + 16 + 4, pgc2At);
  return b;
}

// ---------------------------------------------------------------- tests ----

describe('MPLS playlist parsing', () => {
  test('play items, angles, subpath, marks, duration', () => {
    const playlist = parseMpls(mplsFixture());
    expect(playlist).not.toBeNull();
    expect(playlist!.version).toBe('0200');
    expect(playlist!.playbackType).toBe('standard');
    expect(playlist!.playItems.map((i) => i.clip)).toEqual(['00002', '00001']);
    expect(playlist!.playItems[0]!.durationSec).toBe(60);
    expect(playlist!.playItems[1]!.multiAngle).toBe(true);
    expect(playlist!.playItems[1]!.angleClips).toEqual(['00003']);
    expect(playlist!.angleCount).toBe(2);
    expect(playlist!.totalDurationSec).toBe(90);
    expect(playlist!.subPaths).toHaveLength(1);
    expect(playlist!.subPaths[0]!.items[0]!.clip).toBe('00009');
    expect(playlist!.subPaths[0]!.repeat).toBe(true);
    expect(playlist!.marks).toHaveLength(2);
  });

  test('playback plan honours authored order and angle choice', () => {
    const playlist = parseMpls(mplsFixture())!;
    const angle1 = mplsPlaybackPlan(playlist, 1);
    expect(angle1.map((s) => s.clipFile)).toEqual([
      'BDMV/STREAM/00002.m2ts',
      'BDMV/STREAM/00001.m2ts',
    ]);
    expect(angle1[1]!.startSec).toBe(60);
    const angle2 = mplsPlaybackPlan(playlist, 2);
    expect(angle2[1]!.clip).toBe('00003');
    expect(angle2[0]!.clip).toBe('00002');
    // Angle beyond what exists clamps.
    expect(mplsPlaybackPlan(playlist, 9)[1]!.clip).toBe('00003');
  });

  test('chapters resolve onto the playlist timeline', () => {
    const chapters = mplsChapters(parseMpls(mplsFixture())!);
    expect(chapters.map((c) => c.startSec)).toEqual([0, 75]);
  });

  test('junk is null, truncation drops trailing entries', () => {
    expect(parseMpls(new Uint8Array(64))).toBeNull();
    expect(parseMpls(new TextEncoder().encode('MPLS'))).toBeNull();
    const truncated = mplsFixture().slice(0, 0x3a + 10 + 40);
    const playlist = parseMpls(truncated);
    expect(playlist?.playItems.length).toBeLessThanOrEqual(1);
  });
});

describe('DVD IFO parsing', () => {
  test('VMG region mask and title table', () => {
    const vmg = parseDvdVmgIfo(vmgFixture())!;
    expect(vmg.allowedRegions).toEqual([2]);
    expect(vmg.titleSetCount).toBe(1);
    expect(vmg.titles).toHaveLength(2);
    expect(vmg.titles[0]).toMatchObject({ angleCount: 2, chapterCount: 3, vtsNumber: 1 });
    const free = vmgFixture();
    free[0x23] = 0;
    expect(parseDvdVmgIfo(free)!.allowedRegions).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(parseDvdVmgIfo(new Uint8Array(4096))).toBeNull();
  });

  test('VTS attributes, chapters, PGC cells', () => {
    const vts = parseDvdVtsIfo(vtsFixture())!;
    expect(vts.video).toMatchObject({ standard: 'PAL', aspect: '16:9' });
    expect(vts.audioStreams.map((s) => s.label)).toEqual([
      'EN · AC-3 · 6ch · normal',
      "DE · DTS · 6ch · director's comments",
    ]);
    expect(vts.subpictureStreams[0]!.label).toBe('EN · forced');
    expect(vts.titleChapters[0]).toEqual([
      { pgcNumber: 1, programNumber: 1 },
      { pgcNumber: 1, programNumber: 2 },
      { pgcNumber: 1, programNumber: 3 },
    ]);
    expect(vts.pgcs).toHaveLength(2);
    expect(vts.pgcs[0]!.cells).toHaveLength(4);
    expect(vts.pgcs[0]!.cells[1]).toMatchObject({ blockMode: 1, blockType: 1, interleaved: true });
  });

  test('title plan: chapter times count the angle block once', () => {
    const vmg = parseDvdVmgIfo(vmgFixture())!;
    const vts = parseDvdVtsIfo(vtsFixture())!;
    const plan = dvdTitlePlan(vmg, new Map([[1, vts]]), 1, 1)!;
    expect(plan.angleCount).toBe(2);
    expect(plan.durationSec).toBe(135); // 60 + 30 (one angle) + 45
    expect(plan.chapters.map((c) => c.startSec)).toEqual([0, 60, 90]);
    expect(plan.cells.map((c) => c.index)).toEqual([1, 2, 4]);
    const angle2 = dvdTitlePlan(vmg, new Map([[1, vts]]), 1, 2)!;
    expect(angle2.cells.map((c) => c.index)).toEqual([1, 3, 4]);
    expect(angle2.durationSec).toBe(135);
    const title2 = dvdTitlePlan(vmg, new Map([[1, vts]]), 2)!;
    expect(title2.durationSec).toBe(20);
    expect(dvdTitlePlan(vmg, new Map(), 1)).toBeNull();
    expect(dvdTitlePlan(vmg, new Map([[1, vts]]), 99)).toBeNull();
  });

  test('selected cells and BCD time', () => {
    const vts = parseDvdVtsIfo(vtsFixture())!;
    expect(dvdSelectedCells(vts.pgcs[0]!, 2).map((c) => c.index)).toEqual([1, 3, 4]);
    const b = new Uint8Array(4);
    putBcdTime(b, 0, 3725);
    expect(parseDvdBcdTime(b, 0)).toBe(3725);
    b[1] = 0x1a; // invalid BCD digit
    expect(parseDvdBcdTime(b, 0)).toBeNull();
  });

  test('formatDiscTime', () => {
    expect(formatDiscTime(0)).toBe('0:00');
    expect(formatDiscTime(75)).toBe('1:15');
    expect(formatDiscTime(3725)).toBe('1:02:05');
    expect(formatDiscTime(Number.NaN)).toBe('0:00');
  });
});
