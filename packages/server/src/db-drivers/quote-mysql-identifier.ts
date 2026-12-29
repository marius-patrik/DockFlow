export const quoteMysql = (name: string) => `\`${name.replaceAll('`', '``')}\``;
