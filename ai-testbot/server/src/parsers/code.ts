import fs from "fs";
import path from "path";

export type CodeInfo = { lang: string; text: string; symbols: string[] };

const regexes: Record<string, RegExp[]> = {
  // super lightweight — good enough for MVP
  ".ts": [ /export\s+(?:async\s+)?function\s+([a-zA-Z0-9_]+)/g,
           /export\s+class\s+([a-zA-Z0-9_]+)/g ],
  ".js": [ /function\s+([a-zA-Z0-9_]+)/g, /class\s+([a-zA-Z0-9_]+)/g ],
  ".py": [ /def\s+([a-zA-Z0-9_]+)\s*\(/g, /class\s+([a-zA-Z0-9_]+)/g ],
  ".java": [ /class\s+([A-Z][a-zA-Z0-9_]+)/g, /(?:public|private|protected)\s+[^\(]+\s+([a-zA-Z0-9_]+)\s*\(/g ],
  ".cs": [ /class\s+([A-Z][a-zA-Z0-9_]+)/g, /(?:public|private|protected)\s+[^\(]+\s+([a-zA-Z0-9_]+)\s*\(/g ]
};

export async function parseCode(filePath: string): Promise	CodeInfo> {
  const text = fs.readFileSync(filePath, "utf8");
  const ext = path.extname(filePath).toLowerCase();
  const pats = regexes[ext] || [];
  const found = new Set<string>();
  for (const re of pats) {
    let m;
    while ((m = re.exec(text)) !== null) found.add(m[1]);
  }
  const lang =
    ext === ".ts" ? "typescript" :
    ext === ".js" ? "javascript" :
    ext === ".py" ? "python" :
    ext === ".java" ? "java" :
    ext === ".cs" ? "csharp" : "text";
  return { lang, text, symbols: [...found] };
}
