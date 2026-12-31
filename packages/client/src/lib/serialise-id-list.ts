export function serialiseIdList<T extends string>(visible: T[], hidden: T[]): string {
  return [...visible, ...hidden.map((id) => `-${id}`)].join(',');
}
