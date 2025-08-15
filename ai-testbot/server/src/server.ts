import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import path from "path";
import { store } from "./store";
import { embed } from "./embedding";
import { chat } from "./ollama";
import { parsePdf } from "./parsers/pdf";
import { parseDocx } from "./parsers/docx";
import { parseText } from "./parsers/text";
import { parseCode } from "./parsers/code";
import { splitIntoChunks, extractReqIds } from "./chunk";
import { SYSTEM_PROMPT, userPrompt } from "./prompts";
import { validateSuite } from "./schema";
import { cosine, toCSV, uid } from "./utils";

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

const PORT = Number(process.env.PORT || 7001);
const DATA_DIR = process.env.DATA_DIR || "../uploads";
const MAX_CONTEXT_CHARS = Number(process.env.MAX_CONTEXT_CHARS || 14000);
const TOP_K = Number(process.env.TOP_K || 12);

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const upload = multer({ dest: DATA_DIR });

// --- Upload document
app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const file = req.file!;
    const id = uid();
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype;
    const docType =
      [".pdf"].includes(ext) ? "srs" :
      [".docx"].includes(ext) ? "srs" :
      [".md", ".txt"].includes(ext) ? "text" :
      [".ts",".js",".py",".java",".cs"].includes(ext) ? "code" : "text";

    // persist file under id
    const dst = path.join(DATA_DIR, `${id}${ext}`);
    fs.renameSync(file.path, dst);

    store.insertDoc({
      id, filename: file.originalname, docType,
      mime, createdAt: new Date().toISOString()
    });

    res.json({ ok: true, docId: id, filename: file.originalname, path: dst, docType });
  } catch (e:any) {
    res.status(500).json({ ok:false, error:e.message });
  }
});

// --- Ingest (parse -> chunk -> embed -> store)
app.post("/ingest", async (req, res) => {
  try {
    const { docId } = req.body as { docId: string };
    if (!docId) return res.status(400).json({ ok:false, error: "docId required" });

    const docRow = store.listDocs().find((d:any) => d.id === docId);
    if (!docRow) return res.status(404).json({ ok:false, error: "doc not found" });

    // find actual file
    const files = fs.readdirSync(DATA_DIR).filter(f => f.startsWith(docId));
    if (!files.length) return res.status(404).json({ ok:false, error: "file missing" });
    const filePath = path.join(DATA_DIR, files[0]);
    const ext = path.extname(filePath).toLowerCase();

    let rawText = "";
    let codeSymbols: string[] = [];
    let lang = "text";

    if (ext === ".pdf") rawText = await parsePdf(filePath);
    else if (ext === ".docx") rawText = await parseDocx(filePath);
    else if (ext === ".md" || ext === ".txt") rawText = await parseText(filePath);
    else if ([".ts",".js",".py",".java",".cs"].includes(ext)) {
      const info = await parseCode(filePath);
      rawText = info.text; codeSymbols = info.symbols; lang = info.lang;
    } else rawText = await parseText(filePath);

    const chunksText = splitIntoChunks(rawText, { maxChars: 1800, overlap: 120 });

    // Build metadata per chunk
    const chunksMeta = chunksText.map((t, i) => ({
      id: uid(),
      docId,
      ord: i,
      text: t,
      meta: {
        reqIds: extractReqIds(t),
        file: path.basename(filePath),
        lang,
        symbols: codeSymbols.filter(s => t.includes(s))
      }
    }));

    // Embeddings (in small batches)
    const batchSize = 16;
    const vectors: number[][] = [];
    for (let i = 0; i < chunksMeta.length; i += batchSize) {
      const texts = chunksMeta.slice(i, i + batchSize).map(c => c.text);
      const embs = await embed(texts);
      vectors.push(...embs);
    }

    store.insertChunks(chunksMeta.map((c, idx) => ({
      id: c.id,
      docId: c.docId,
      ord: c.ord,
      text: c.text,
      meta: c.meta,
      embedding: vectors[idx]
    })));

    res.json({ ok: true, chunks: chunksMeta.length, symbols: codeSymbols.length });
  } catch (e:any) {
    res.status(500).json({ ok:false, error:e.message });
  }
});

// --- Generate tests
app.post("/generate-tests", async (req, res) => {
  try {
    const body = req.body as {
      scope?: { docIds?: string[], query?: string, reqIds?: string[] };
      target?: { language: string, framework: "pytest"|"jest"|"junit"|"nunit"|"robot"|"postman", styles?: string[] };
    };

    const scope = body.scope || {};
    const target = body.target || { language: "python", framework: "pytest", styles: ["unit","bdd"] };
    const candidateChunks = store.getAllChunks(scope.docIds || []);

    // Retriever
    let selected = candidateChunks;
    if (scope.query) {
      const [qv] = await embed([scope.query]);
      const scored = candidateChunks.map(c => ({ c, score: cosine(c.embedding, qv) }))
        .sort((a,b) => b.score - a.score)
        .slice(0, TOP_K)
        .map(x => x.c);
      selected = scored;
    }

    if (scope.reqIds?.length) {
      const set = new Set(scope.reqIds.map(r => r.toUpperCase()));
      const filtered = candidateChunks.filter(c =>
        (c.meta?.reqIds || []).some((r:string) => set.has(r)));
      if (filtered.length) selected = filtered.slice(0, TOP_K);
    }

    // Build context
    let context = "";
    const pick = selected.slice(0, TOP_K);
    for (const ch of pick) {
      const add = `\n[${ch.meta?.file || "doc"} #${ch.ord}] ${ch.text}\n`;
      if ((context.length + add.length) > MAX_CONTEXT_CHARS) break;
      context += add;
    }

    // Collect artifacts for prompt fields
    const requirements: string[] = [];
    const designSnips: string[] = [];
    const codeSymbols = new Set<string>();
    for (const ch of pick) {
      (ch.meta?.reqIds || []).forEach((r:string) => requirements.push(r + " — " + summarizeLine(ch.text)));
      if ((ch.meta?.lang || "") === "text" || (ch.meta?.file||"").endsWith(".pdf") || (ch.meta?.file||"").endsWith(".docx"))
        designSnips.push(summarizePara(ch.text));
      (ch.meta?.symbols || []).forEach((s:string)=> codeSymbols.add(s));
    }

    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt({
          scope: scope.query || (scope.reqIds||[]).join(",") || "entire selection",
          requirements: dedupe(requirements).slice(0, 20),
          designSnippets: dedupe(designSnips).slice(0, 12),
          codeSymbols: [...codeSymbols].slice(0, 40),
          target: { framework: target.framework, language: target.language, styles: target.styles || ["unit","bdd"] }
      }) + `\n\nContext:\n${context}\n` }
    ] as const;

    // Ask model to return JSON (Ollama: format=json)
    let content = await chat(messages as any, { json: true });

    // Validate & repair if needed
    let suite: any;
    if (!safeParseJSON(content, (o) => (suite = o))) {
      // try one-shot repair: ask for JSON only
      const repairMsg = [
        ...messages,
        { role: "user", content: "Your previous output wasn't valid JSON. Return ONLY valid JSON per schema." as any }
      ];
      content = await chat(repairMsg as any, { json: true });
    }
    if (!safeParseJSON(content, (o)=> (suite = o))) {
      return res.status(422).json({ ok:false, error: "model did not return valid JSON", raw: content });
    }

    const valid = validateSuite(suite);
    if (!valid) {
      return res.status(422).json({ ok:false, error: "schema validation failed", issues: validateSuite.errors, raw: suite });
    }

    res.json({ ok:true, suite });
  } catch (e:any) {
    res.status(500).json({ ok:false, error:e.message });
  }
});

// --- Export CSV (flat)
app.post("/export/csv", async (req, res) => {
  try {
    const { suite } = req.body;
    const rows: string[][] = [["id","title","type","priority","steps","expected","requirements","code_symbols"]];
    for (const t of suite.tests || []) {
      rows.push([
        t.id, t.title, t.type, t.priority,
        (t.steps||[]).join(" | "), (t.expected||[]).join(" | "),
        (t.coverage?.requirements||[]).join(" "),
        (t.coverage?.code_symbols||[]).join(" ")
      ]);
    }
    const csv = toCSV(rows);
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="tests.csv"`);
    res.send(csv);
  } catch (e:any) {
    res.status(500).json({ ok:false, error:e.message });
  }
});

app.get("/docs", (req,res)=> {
  res.json({ ok:true, docs: store.listDocs() });
});

app.listen(PORT, () => console.log(`server listening on http://localhost:${PORT}`));

// --- helpers
function safeParseJSON(s: string, cb: (o:any)=>void) {
  try { const o = JSON.parse(s); cb(o); return true; } catch { return false; }
}
function dedupe<T>(arr: T[]) { return [...new Set(arr)]; }
function summarizeLine(t: string) { return t.trim().split("\n")[0].slice(0, 180); }
function summarizePara(t: string) { return t.trim().split("\n").slice(0,3).join(" ").slice(0, 240); }
