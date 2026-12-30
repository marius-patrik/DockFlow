import type { DiscEntry, DiscInspection, DiscKind, DiscTitle } from './video-disc';
import { base } from './video-disc-base';
import { pushVcdTracks } from './video-disc-push-vcd-tracks';
import { upper } from './video-disc-upper';

export function classifyDisc(entries: DiscEntry[], label = ''): DiscInspection {
  const norm = entries.map((e) => ({ ...e, up: upper(e.path) }));
  const has = (prefix: string) =>
    norm.some((e) => e.up === prefix || e.up.startsWith(`${prefix}/`));
  const totalBytes = entries.reduce((s, e) => s + e.sizeBytes, 0);
  const titles: DiscTitle[] = [];
  let kind: DiscKind = 'unknown';
  let menus = { present: false, status: 'No disc menus in this structure.' };
  let encryption: DiscInspection['encryption'] = {
    status: 'none-detected',
    detail: 'No AACS/BD+ structure detected; unencrypted content plays directly.',
  };

  if (has('BDMV')) {
    kind = 'bluray';
    const streams = norm
      .filter((e) => /^BDMV\/STREAM\/\d+\.M2TS$/.test(e.up))
      .sort((a, b) => a.up.localeCompare(b.up));
    const largest = streams.reduce((m, e) => Math.max(m, e.sizeBytes), 0);
    for (const s of streams) {
      titles.push({
        id: `stream-${base(s.path).replace(/\.M2TS$/, '')}`,
        kind: 'bluray-stream',
        label: `Stream ${base(s.path)}`,
        files: [s.path],
        sizeBytes: s.sizeBytes,
        mainFeature: s.sizeBytes === largest && largest > 0,
        playable: true,
      });
    }
    for (const p of norm.filter((e) => /^BDMV\/PLAYLIST\/\d+\.MPLS$/.test(e.up))) {
      titles.push({
        id: `playlist-${base(p.path).replace(/\.MPLS$/, '')}`,
        kind: 'bluray-playlist',
        label: `Playlist ${base(p.path)}`,
        files: [p.path],
        sizeBytes: p.sizeBytes,
        mainFeature: false,
        playable: false,
      });
    }
    menus = {
      present: has('BDMV/JAR') || norm.some((e) => e.up.endsWith('.BDJO')),
      status:
        'Blu-ray menus are BD-J/HDMV programs (licensed runtime); Dockflow lists titles/playlists and plays streams — menu execution is not available.',
    };
    if (has('BDSVM') || has('SLYVM')) {
      encryption = {
        status: 'bd-plus',
        detail:
          'BD+ protection structure present. Dockflow does not circumvent BD+; only unencrypted streams play.',
      };
    } else if (has('AACS')) {
      encryption = {
        status: 'aacs',
        detail:
          'AACS structure present. Commercial Blu-ray discs are AACS-encrypted and need licensed keys Dockflow does not ship; unencrypted/authored discs play. No circumvention is performed.',
      };
    }
  } else if (has('VIDEO_TS')) {
    kind = 'dvd';
    const byTitle = new Map<number, DiscEntry[]>();
    for (const e of norm) {
      const m = /^VIDEO_TS\/VTS_(\d+)_(\d+)\.VOB$/.exec(e.up);
      if (!m || m[2] === '0') continue; // _0 is the menu VOB
      const list = byTitle.get(Number(m[1])) ?? [];
      list.push(e);
      byTitle.set(Number(m[1]), list);
    }
    const sizes = [...byTitle.values()].map((l) => l.reduce((s, e) => s + e.sizeBytes, 0));
    const largest = Math.max(0, ...sizes);
    for (const [num, files] of [...byTitle.entries()].sort((a, b) => a[0] - b[0])) {
      const sorted = files.sort((a, b) => a.path.localeCompare(b.path));
      const size = sorted.reduce((s, e) => s + e.sizeBytes, 0);
      titles.push({
        id: `title-${num}`,
        kind: 'dvd-title',
        label: `Title ${num}`,
        files: sorted.map((e) => e.path),
        sizeBytes: size,
        mainFeature: size === largest && largest > 0,
        playable: true,
      });
    }
    menus = {
      present: norm.some((e) => /VIDEO_TS\/(VIDEO_TS|VTS_\d+_0)\.VOB$/.test(e.up)),
      status:
        'DVD menus (IFO navigation) are listed, not executed; titles play directly with their audio/subtitle streams, chapters come from the extracted title probe.',
    };
    encryption = {
      status: 'css-unknown',
      detail:
        'CSS encryption cannot be detected from a file listing. Unencrypted/authored DVDs play; CSS-encrypted commercial discs need licensed keys Dockflow does not ship. No circumvention is performed.',
    };
  } else if (has('SVCD') || has('MPEG2')) {
    kind = 'svcd';
    pushVcdTracks(norm, titles, /^MPEG2\/.*\.(MPG|MPEG)$/);
    menus = {
      present: has('SVCD'),
      status: 'SVCD playback-control menus are listed; tracks play directly.',
    };
  } else if (has('MPEGAV') || has('VCD')) {
    kind = 'vcd';
    pushVcdTracks(norm, titles, /^MPEGAV\/.*\.(DAT|MPG|MPEG)$/);
    menus = {
      present: has('VCD'),
      status: 'VCD playback-control menus are listed; tracks play directly.',
    };
  } else if (norm.some((e) => e.up.endsWith('.CDA'))) {
    kind = 'audiocd';
    for (const e of norm
      .filter((x) => x.up.endsWith('.CDA'))
      .sort((a, b) => a.up.localeCompare(b.up))) {
      titles.push({
        id: `track-${base(e.path)
          .replace(/\.CDA$/, '')
          .toLowerCase()}`,
        kind: 'audio-track',
        label: base(e.path),
        files: [e.path],
        sizeBytes: e.sizeBytes,
        mainFeature: false,
        playable: false,
      });
    }
    menus = {
      present: false,
      status:
        'Audio CD: track list from .cda entries; rip/playback needs the physical drive or a CUE+audio image.',
    };
  } else if (entries.length > 0) {
    kind = 'data';
  }

  return {
    kind,
    label,
    titles,
    entryCount: entries.length,
    totalBytes,
    menus,
    encryption,
    region:
      kind === 'dvd'
        ? 'Region coding lives in the IFO/disc, not the file listing; Dockflow does not enforce region coding on unencrypted titles.'
        : kind === 'bluray'
          ? 'Blu-ray region coding is enforced by licensed players; Dockflow does not enforce it on unencrypted streams.'
          : 'No region coding for this disc type.',
  };
}
