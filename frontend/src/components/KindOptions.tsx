import { Fragment, type ReactNode } from "react";
import { groupByKind } from "../schematic/partGroups";

/**
 * Options of a part picker, one <optgroup> per kind of part (dielectric, technology,
 * core...). A list with a single kind stays flat.
 */
export function KindOptions<T extends { id: string; group?: string }>({
  parts,
  label,
}: {
  parts: T[];
  label: (part: T) => ReactNode;
}) {
  return (
    <>
      {groupByKind(parts).map((g) => {
        const options = g.parts.map((p) => (
          <option key={p.id} value={p.id}>
            {label(p)}
          </option>
        ));
        return g.label === null ? (
          <Fragment key="todas">{options}</Fragment>
        ) : (
          <optgroup key={g.label} label={g.label}>
            {options}
          </optgroup>
        );
      })}
    </>
  );
}
