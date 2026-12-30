/**
 * Music slice 24 smoke: caption parsing (VTT/SRT/transcript JSON),
 * voice commands EN/CS/SK, contrast/palette maths and procedure
 * presence in the router composition (auto-MCP projection source).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { activeCueIndex } from '../../packages/client/src/lib/active-cue-index';
import { contrastRatio } from '../../packages/client/src/lib/contrast-ratio';
import { paletteColourAt } from '../../packages/client/src/lib/palette-colour-at';
import { parseCaptions } from '../../packages/client/src/lib/parse-captions';
import { parseVoiceCommand } from '../../packages/client/src/lib/parse-voice-command';
import { scrimOpacityForContrast } from '../../packages/client/src/lib/scrim-opacity-for-contrast';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const vtt = parseCaptions(
  'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<v Anna>Ahoj</v>\n\n00:00:04.000 --> 00:00:06.000\nSvet\n',
);
check('vtt cues', vtt.format === 'vtt' && vtt.cues.length === 2 && vtt.cues[0]?.speaker === 'Anna');
check('active cue', activeCueIndex(vtt.cues, 5) === 1);

const json = parseCaptions(
  JSON.stringify({ segments: [{ startTime: 0, endTime: 2, body: 'Welcome', speaker: 'Host' }] }),
);
check('transcript json', json.format === 'json' && json.cues[0]?.text === 'Welcome');

check('voice sk next', parseVoiceCommand('ďalšia')?.kind === 'next');
check('voice play query', parseVoiceCommand('hraj Yzomandias')?.kind === 'play-query');
check('voice unknown null', parseVoiceCommand('order pizza') === null);

check('contrast 21:1', Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 0.1);
check('scrim for grey', scrimOpacityForContrast('#8A8A8A', '#FFFFFF') > 0);
check('okabe-ito sample', paletteColourAt('okabe-ito', 0) === '#E69F00');

const routerSource = await readFile(
  join(import.meta.dir, '../../packages/server/src/music.ts'),
  'utf8',
);
check('procedures composed into router', routerSource.includes('musicAccessibilityProcedures'));
const serverSource = await readFile(
  join(import.meta.dir, '../../packages/server/src/music-accessibility.ts'),
  'utf8',
);
for (const name of ['accessibilityCatalogue', 'episodeCaptions', 'parseCaptions', 'voiceCommand']) {
  check(`procedure ${name}`, serverSource.includes(`${name}:`));
}
check('transcript fetch SSRF-guarded', serverSource.includes('fetchUpstream'));

console.log(failures ? `${failures} failure(s)` : 'all ok');
process.exit(failures ? 1 : 0);
