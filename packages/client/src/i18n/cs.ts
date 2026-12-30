/** Czech translations — lazy-loaded by ensureLanguage (perf budget: no locale ships in the initial chunk). Split into part files under ./cs/ so no single file is a god-file; merged deep, later parts win. Semantically merged 2026-12-28: dev tree wins duplicate paths, recovered sections from PR #189 fill paths dev lost. Never union-merge this file; resolve conflicts semantically section by section. */
import part01 from './cs/part-01';
import part02 from './cs/part-02';
import part03 from './cs/part-03';
import part04 from './cs/part-04';
import part05 from './cs/part-05';
import part06 from './cs/part-06';
import part07 from './cs/part-07';
import part08 from './cs/part-08';
import part08b from './cs/part-08b';
import part09 from './cs/part-09';
import part10 from './cs/part-10';
import part11 from './cs/part-11';
import part12 from './cs/part-12';
import part13 from './cs/part-13';
import part14 from './cs/part-14';
import part15 from './cs/part-15';
import part16 from './cs/part-16';
import part16b from './cs/part-16b';
import part17 from './cs/part-17';
import part17b from './cs/part-17b';
import part17c from './cs/part-17c';
import part18 from './cs/part-18';
import part19 from './cs/part-19';
import part20 from './cs/part-20';
import part21 from './cs/part-21';
import { mergeLocaleParts } from './merge-locale-parts';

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
