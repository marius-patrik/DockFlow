export function CustomSvgIcon({
  svg,
  size,
  className,
  color,
}: {
  svg: string;
  size: number;
  className?: string | undefined;
  color?: string | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{ display: 'inline-flex', width: size, height: size, color, flexShrink: 0 }}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized on upload/parse (sanitizeSvg)
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
