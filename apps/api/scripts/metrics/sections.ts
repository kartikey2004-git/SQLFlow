
export const PARAM_NAMES = ["window", "capacity", "cap_bytes"] as const;
export type ParamName = (typeof PARAM_NAMES)[number];

export type Target = "app" | "sandbox";

export interface MetricSection {
  name: string;
  target: Target;
  params: ParamName[];
  sql: string;
}

const NAME_LINE = /^--\s*name:\s*(\S+)\s*$/;
const DB_LINE = /^--\s*db:\s*(\S+)\s*$/;
const PARAMS_LINE = /^--\s*params:(.*)$/;

export function parseSections(text: string): MetricSection[] {
  const sections: MetricSection[] = [];
  let current: { name: string; target: Target; params: ParamName[] | null; body: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const sql = current.body.join("\n").trim();
    const hasStatement = current.body.some((line) => {
      const t = line.trim();

      return t !== "" && !t.startsWith("--");
    });

    if (!hasStatement) throw new Error(`metrics section "${current.name}" has no SQL`);
    sections.push({
      name: current.name,
      target: current.target,
      params: current.params ?? ["window"],
      sql,
    });
  };

  for (const line of text.split(/\r?\n/)) {
    const name = NAME_LINE.exec(line);

    if (name) {
      flush();
      if (sections.some((s) => s.name === name[1])) throw new Error(`duplicate metrics section "${name[1]}"`);
      current = { name: name[1]!, target: "app", params: null, body: [] };
      continue;
    }

    if (!current) continue;

    if (current.body.length === 0) {
      const db = DB_LINE.exec(line);

      if (db) {
        if (db[1] !== "sandbox" && db[1] !== "app") throw new Error(`unknown db "${db[1]}" in "${current.name}"`);
        current.target = db[1] as Target;
        continue;
      }

      const params = PARAMS_LINE.exec(line);

      if (params) {
        const names = params[1]!.split(",").map((p) => p.trim()).filter(Boolean);

        for (const n of names) {
          if (!(PARAM_NAMES as readonly string[]).includes(n)) {
            throw new Error(`unknown param "${n}" in "${current.name}"`);
          }
        }

        current.params = names as ParamName[];
        continue;
      }
    }

    current.body.push(line);
  }

  flush();

  return sections;
}

export function paramValues(section: MetricSection, values: Record<ParamName, unknown>): unknown[] {
  return section.params.map((p) => {
    const v = values[p];
    if (v === undefined) throw new Error(`section "${section.name}" needs param "${p}" but none was given`);

    return v;
  });
}
