/* ------------------------------------------------- export / import -- */

export const escapeFfmetadata = (value: string) => value.replace(/([=;#\\\n])/g, '\\$1');
