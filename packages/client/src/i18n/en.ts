/** English translations — lazy-loaded by ensureLanguage (perf budget: no locale ships in the initial chunk). Split into part files under ./en/ so no single file is a god-file; merged deep, later parts win. */
import part01 from './en/part-01';
import part02 from './en/part-02';
import part03 from './en/part-03';
import part04 from './en/part-04';
import part05 from './en/part-05';
import part06 from './en/part-06';
import part07 from './en/part-07';
import part08 from './en/part-08';
import part08b from './en/part-08b';
import part09 from './en/part-09';
import part10 from './en/part-10';
import part11 from './en/part-11';
import part12 from './en/part-12';
import part13 from './en/part-13';
import part14 from './en/part-14';
import part15 from './en/part-15';
import part16 from './en/part-16';
import part16b from './en/part-16b';
import part16c from './en/part-16c';
import part17 from './en/part-17';
import part18 from './en/part-18';
import part19 from './en/part-19';
import part20 from './en/part-20';
import part21 from './en/part-21';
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
  part16c,
  part17,
  part18,
  part19,
  part20,
  part21,
);
