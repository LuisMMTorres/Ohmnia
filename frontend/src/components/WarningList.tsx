import { useState } from "react";

export interface WarningItem {
  text: string;
  className?: string;
}

interface Props {
  /** Messages to show; plain strings or objects with an extra CSS class. Duplicates are dropped. */
  items: (string | WarningItem)[];
  /** Header text, before the count. */
  title?: string;
  /** Open when first shown; the viewer's last choice for this `storageKey` wins. */
  defaultOpen?: boolean;
  /** Remembers open/closed per list (e.g. "simulador"), so the choice survives a new simulation. */
  storageKey?: string;
  /** "box": yellow boxes (simulator, design); "note": the small notes used by the benches. */
  variant?: "box" | "note";
  small?: boolean;
}

/** "D1: VF do datasheet…" → "D1"; messages without a reference designator go under "". */
const REF = /^([A-Za-z]{1,4}[0-9]+[A-Za-z0-9_]*)\s*:\s+/;

export function componentRef(text: string): string {
  return REF.exec(text)?.[1] ?? "";
}

export function groupByComponent(items: WarningItem[]): [string, WarningItem[]][] {
  const groups = new Map<string, WarningItem[]>();
  for (const it of items) {
    const ref = componentRef(it.text);
    const list = groups.get(ref);
    if (list) list.push(it);
    else groups.set(ref, [it]);
  }
  return [...groups.entries()];
}

function readOpen(key: string | undefined, fallback: boolean): boolean {
  if (!key) return fallback;
  try {
    const v = localStorage.getItem(`ohmnia.warnings.${key}`);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}

function saveOpen(key: string | undefined, open: boolean): void {
  if (!key) return;
  try {
    localStorage.setItem(`ohmnia.warnings.${key}`, open ? "1" : "0");
  } catch {
    // private window or blocked storage: the choice just isn't remembered
  }
}

/**
 * Collapsible list of warnings: a header with the count (and the components involved) that
 * opens and closes the list, a general "Expandir tudo / Recolher tudo" button, and one fold per
 * component when the list is open. Collapsed by default, since most of these are modelling notes
 * that repeat on every run; nothing is dropped, the header always says how many there are.
 */
export function WarningList({
  items,
  title = "Advertências",
  defaultOpen = false,
  storageKey,
  variant = "box",
  small = false,
}: Props) {
  const [open, setOpen] = useState(() => readOpen(storageKey, defaultOpen));
  // components whose messages are folded inside an open list
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const seen = new Set<string>();
  const list: WarningItem[] = [];
  for (const raw of items) {
    const it = typeof raw === "string" ? { text: raw } : raw;
    if (seen.has(it.text)) continue;
    seen.add(it.text);
    list.push(it);
  }
  if (list.length === 0) return null;

  const groups = groupByComponent(list);
  const refs = groups.map(([ref]) => ref).filter(Boolean);
  const grouped = refs.length > 0 && groups.length > 1;
  const show = (o: boolean) => {
    saveOpen(storageKey, o);
    setOpen(o);
  };
  const toggle = () => show(!open);
  const expandAll = () => {
    setFolded(new Set());
    show(true);
  };
  const collapseAll = () => {
    setFolded(new Set());
    show(false);
  };
  const toggleGroup = (ref: string) =>
    setFolded((f) => {
      const next = new Set(f);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return next;
    });
  const allOpen = open && (!grouped || groups.every(([ref]) => !folded.has(ref)));

  const renderItem = (it: WarningItem) =>
    variant === "box" ? (
      <li key={it.text} className={it.className}>
        {it.text}
      </li>
    ) : (
      <p key={it.text} className={`small note ${it.className ?? ""}`.trim()}>
        {it.text}
      </p>
    );

  const body = grouped ? (
    groups.map(([ref, its]) => {
      const isOpen = !folded.has(ref);
      return (
        <div key={ref || "_"} className="warning-group">
          <button
            type="button"
            className="warning-group-title"
            aria-expanded={isOpen}
            onClick={() => toggleGroup(ref)}
          >
            <span className="warning-caret" aria-hidden="true">
              {isOpen ? "▾" : "▸"}
            </span>
            {ref || "Geral"} <span className="muted">({its.length})</span>
          </button>
          {isOpen &&
            (variant === "box" ? (
              <ul className={`warnings${small ? " small" : ""}`}>{its.map(renderItem)}</ul>
            ) : (
              its.map(renderItem)
            ))}
        </div>
      );
    })
  ) : variant === "box" ? (
    <ul className={`warnings${small ? " small" : ""}`}>{list.map(renderItem)}</ul>
  ) : (
    list.map(renderItem)
  );

  return (
    <div className={`warning-list${small ? " small" : ""}`}>
      <div className="warning-header">
        <button
          type="button"
          className="warning-toggle"
          aria-expanded={open}
          onClick={toggle}
          title={open ? "Esconder" : "Mostrar"}
        >
          <span className="warning-caret" aria-hidden="true">
            {open ? "▾" : "▸"}
          </span>
          <span className="warning-icon" aria-hidden="true">
            ⚠
          </span>
          <strong>
            {title} ({list.length})
          </strong>
          {!open && refs.length > 0 && <span className="warning-refs">{refs.join(", ")}</span>}
          <span className="warning-action">{open ? "esconder" : "mostrar"}</span>
        </button>
        <button
          type="button"
          className="warning-all"
          onClick={allOpen ? collapseAll : expandAll}
          title={
            allOpen
              ? "Recolher todas as advertências desta lista"
              : "Exibir todas as advertências desta lista, de todos os componentes"
          }
        >
          {allOpen ? "Recolher tudo" : "Expandir tudo"}
        </button>
      </div>
      {open && <div className="warning-body">{body}</div>}
    </div>
  );
}
