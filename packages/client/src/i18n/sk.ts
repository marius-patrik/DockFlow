/** Slovak translations — lazy-loaded by ensureLanguage (perf budget: no locale ships in the initial chunk). Split into part files under ./sk/ so no single file is a god-file; merged deep, later parts win. Semantically merged 2026-12-28: dev tree wins duplicate paths, recovered sections from PR #189 fill paths dev lost. Never union-merge this file; resolve conflicts semantically section by section. */

import { mergeLocaleParts } from './merge-locale-parts';
import part01 from './sk/part-01';
import part02 from './sk/part-02';
import part03 from './sk/part-03';
import part04 from './sk/part-04';
import part05 from './sk/part-05';
import part06 from './sk/part-06';
import part07 from './sk/part-07';
import part08 from './sk/part-08';
import part08b from './sk/part-08b';
import part09 from './sk/part-09';
import part10 from './sk/part-10';
import part11 from './sk/part-11';
import part12 from './sk/part-12';
import part13 from './sk/part-13';
import part14 from './sk/part-14';
import part15 from './sk/part-15';
import part16 from './sk/part-16';
import part16b from './sk/part-16b';
import part17 from './sk/part-17';
import part17b from './sk/part-17b';
import part17c from './sk/part-17c';
import part18 from './sk/part-18';
import part19 from './sk/part-19';
import part20 from './sk/part-20';
import part21 from './sk/part-21';

export default mergeLocaleParts(
  part01,
  part02,
  part03,
  part04,
  part05,
  part06,
  part07,
  part08,
  part08b,
  part09,
  part10,
  part11,
  part12,
  part13,
  part14,
  part15,
  part16,
  part16b,
  part17,
  part17b,
  part17c,
  part18,
  part19,
  part20,
  part21,
);
