/**
 * Image slice 28 (§43): metadata & File Info verification — pure
 * rules split by domain under plugins/image/functions/image-metadata/; this barrel
 * keeps one import surface for panel, server probes and tests.
 */
export * from './image-metadata/catalogue';
export * from './image-metadata/containers-policy';
export * from './image-metadata/exif-iptc';
export * from './image-metadata/xmp';
