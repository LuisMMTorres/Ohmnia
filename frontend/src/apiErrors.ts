/** Turn an error body from the backend into a short message in Portuguese.
 * FastAPI returns a list of validation errors (`[{type, loc, msg, input, ctx}]`) when the data
 * sent is not valid; the raw JSON means nothing to the user, so each item is described. */

interface ValidationItem {
  type?: string;
  loc?: (string | number)[];
  msg?: string;
  ctx?: Record<string, unknown>;
}

const SECTIONS: Record<string, [string, string]> = {
  wires: ["fio", "fios"],
  components: ["componente", "componentes"],
  labels: ["rótulo", "rótulos"],
  probes: ["ponteira", "ponteiras"],
  analyses: ["análise", "análises"],
};

const FIELDS: Record<string, string> = {
  points: "pontos",
  params: "parâmetros",
  target: "ponto medido",
  reference: "referência",
  name: "nome",
  kind: "tipo",
};

function where(loc: (string | number)[]): string {
  const parts: string[] = [];
  const path = loc.filter((p) => p !== "body" && p !== "schematic");
  for (let i = 0; i < path.length; i++) {
    const p = path[i]!;
    const section = typeof p === "string" ? SECTIONS[p] : undefined;
    const next = path[i + 1];
    if (section && typeof next === "number") {
      parts.push(`${section[0]} nº ${next + 1}`);
      i++;
    } else if (section) parts.push(section[1]);
    else if (typeof p === "string") parts.push(FIELDS[p] ?? p);
  }
  return parts.join(", ");
}

function what(item: ValidationItem): string {
  const ctx = item.ctx ?? {};
  switch (item.type) {
    case "too_short": {
      const min = Number(ctx.min_length);
      if (item.loc?.at(-1) === "points" && min === 2)
        return "tem só um ponto (fio de comprimento zero). Apague esse fio e desenhe-o de novo";
      return `precisa de pelo menos ${min} itens (tem ${String(ctx.actual_length)})`;
    }
    case "too_long":
      return `aceita no máximo ${String(ctx.max_length)} itens`;
    case "missing":
      return "está faltando";
    default:
      return item.msg ?? "valor inválido";
  }
}

const isItem = (x: unknown): x is ValidationItem =>
  typeof x === "object" && x !== null && ("loc" in x || "msg" in x);

export function errorText(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length && detail.every(isItem)) {
    const lines = detail.slice(0, 3).map((d) => {
      const at = where(d.loc ?? []);
      return at ? `${at[0]!.toUpperCase()}${at.slice(1)}: ${what(d)}.` : `${what(d)}.`;
    });
    if (detail.length > 3) lines.push(`(e mais ${detail.length - 3} problema(s))`);
    return `Dados inválidos enviados ao servidor. ${lines.join(" ")}`;
  }
  return JSON.stringify(detail);
}
