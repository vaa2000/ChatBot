import { v4 as uuidv4 } from "uuid";

export function uid() { return uuidv4(); }

export function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i] ?? 0;
    dot += x * y; na += x * x; nb += y * y;
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-8);
}

export function toCSV(rows: string[][]) {
  const esc = (s: string) => `"${s.replaceAll(`"`, `""`)}"`;
  return rows.map(r => r.map(c => esc(c ?? "")).join(",")).join("\n");
}
