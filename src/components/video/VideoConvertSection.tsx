/** Video sidebar section: convert (dialog + custom profile editor,
 * logo/bitmap burn-in), record with §17 directory/pattern settings,
 * timeshift buffer for live streams, stream out, and the server job
 * list. Jobs/buffers live server-side and survive panel close. */

/** Split into declaration parts under ./VideoConvertSection/ so no single file is a god-file. */
export { VideoConvertSection } from './VideoConvertSection/part-02';
