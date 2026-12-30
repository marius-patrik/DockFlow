/** Family name: the prefix before the first dot (Blender rule). */
export function metaballFamilyName(objectName: string): string {
  const dotIndex = objectName.indexOf('.');
  return dotIndex > 0 ? objectName.slice(0, dotIndex) : objectName;
}
