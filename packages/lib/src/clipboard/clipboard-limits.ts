/**
 * Canonical clipboard payload caps, shared by the client recorder
 * (record-clipboard.ts) and the server input schema
 * (packages/server/src/clipboard-item-input.ts): one definition, so
 * the client never records an item the server would refuse. Lengths
 * are string lengths (chars), matching both sides' checks.
 */
export const MAX_TEXT = 256 * 1024;
export const MAX_IMAGE_DATA_URL = 1_500_000;
/** Combined text+html+image cap, so one item cannot stack all maxima. */
export const MAX_CLIPBOARD_ITEM_CHARS = 2_000_000;
export const LOCAL_KEY = 'dockflow-clipboard-history';
