/** CJK vertical metrics status: advance/rotation class per character. */
export function verticalMetrics(text: string): {
  char: string;
  advanceEm: number;
  rotated: boolean;
  kinsoku: 'start-prohibited' | 'end-prohibited' | 'none';
}[] {
  return [...text].map((char) => {
    const code = char.codePointAt(0) ?? 0;
    const cjk =
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef);
    return {
      char,
      advanceEm: cjk ? 1 : 0.5,
      rotated: !cjk && /[\p{L}\p{N}]/u.test(char),
      kinsoku: '、。）」』】'.includes(char)
        ? 'start-prohibited'
        : '（「『【'.includes(char)
          ? 'end-prohibited'
          : 'none',
    };
  });
}
