const BITMAP_SUBS = new Set(['hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle', 'xsub']);
export const isBitmapSubtitle = (codec: string) => BITMAP_SUBS.has(codec);
