/** Parts of a picker split by kind (technology, construction), as the server labels them. */
export interface KindGroup<T> {
  /** Group name; null when the list has a single kind and is shown without groups. */
  label: string | null;
  parts: T[];
}

export const OTHER_KIND = "Outros (tipo não informado no catálogo)";

/**
 * Groups in the order the server sent the parts (it sorts them by kind); parts without a
 * stated kind go last under "Outros". A list with one kind only stays flat.
 */
export function groupByKind<T extends { group?: string }>(parts: T[]): KindGroup<T>[] {
  const byLabel = new Map<string, T[]>();
  for (const p of parts) {
    const label = p.group || OTHER_KIND;
    const list = byLabel.get(label);
    if (list) list.push(p);
    else byLabel.set(label, [p]);
  }
  if (byLabel.size <= 1) return parts.length ? [{ label: null, parts }] : [];
  const groups = [...byLabel].map(([label, list]) => ({ label, parts: list }));
  return [
    ...groups.filter((g) => g.label !== OTHER_KIND),
    ...groups.filter((g) => g.label === OTHER_KIND),
  ];
}
