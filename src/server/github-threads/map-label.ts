export const mapLabel = (label: {
  id: number | bigint;
  name: string;
  color: string;
  description: string | null;
  default: boolean;
}) => ({
  id: Number(label.id),
  name: label.name,
  color: label.color,
  description: label.description,
  default: label.default,
});
