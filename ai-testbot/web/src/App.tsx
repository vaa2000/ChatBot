import React, { useState } from "react";

type Suite = {
  version: string;
  tests: any[];
};

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [docId, setDocId] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [query, setQuery] = useState("Generate tests for Login module. Include lockout, password policy, roles.");
  const [reqIds, setReqIds] = useState("");
  const [suite, setSuite] = useState<Suite | null>(null);
  const [language, setLanguage] = useState("python");
  const [framework, setFramework] = useState("pytest");

  const log = (s: string) => setLogs(prev => [s, ...prev]);

  async function uploadFile() {
    if (!file) return;
    const f = new FormData(); f.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: f });
    const data = await res.json();
    if (!data.ok) { log("Upload failed: "+data.error); return; }
    setDocId(data.docId);
    log(`Uploaded ${data.filename} → docId=${data.docId}`);
  }

  async function ingest() {
    if (!docId) { log("No docId"); return; }
    const res = await fetch("/api/ingest", { method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ docId }) });
    const data = await res.json();
    if (!data.ok) { log("Ingest failed: "+data.error); return; }
    log(`Ingested. chunks=${data.chunks} symbols=${data.symbols}`);
  }

  async function generate() {
    const body:any = {
      scope: { docIds: docId ? [docId] : [], query: query || undefined,
               reqIds: reqIds ? reqIds.split(",").map(x=>x.trim()) : undefined },
      target: { language, framework, styles: ["unit","bdd"] }
    };
    const res = await fetch("/api/generate-tests", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body) });
    const data = await res.json();
    if (!data.ok) { log("Generate failed: "+(data.error||"unknown")); console.log(data); return; }
    setSuite(data.suite);
    log("Generated test suite ✔");
  }

  async function exportCsv() {
    if (!suite) return;
    const res = await fetch("/api/export/csv", { method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ suite }) });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "tests.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", margin: "2rem", maxWidth: 980 }}>
      <h1>AI TestBot (Local & Free)</h1>

      <section style={{ border: "1px solid #ddd", padding: 16, borderRadius: 8, marginBottom: 16 }}>
        <h3>1) Upload SRS/SDD/Code</h3>
        <input type="file" onChange={(e)=> setFile(e.target.files?.[0] ?? null)} />
        <button onClick={uploadFile} disabled={!file} style={{ marginLeft: 8 }}>Upload</button>
        {docId && <div style={{ marginTop:8 }}>docId: <code>{docId}</code></div>}
      </section>

      <section style={{ border: "1px solid #ddd", padding: 16, borderRadius: 8, marginBottom: 16 }}>
        <h3>2) Ingest</h3>
        <button onClick={ingest} disabled={!docId}>Parse → Chunk → Embed</button>
      </section>

      <section style={{ border: "1px solid #ddd", padding: 16, borderRadius: 8, marginBottom: 16 }}>
        <h3>3) Generate Tests</h3>
        <div style={{ display:"grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <label>Query / Scope <textarea value={query} onChange={e=>setQuery(e.target.value)} rows={4}/></label>
          <div>
            <label>Requirement IDs (comma) <input value={reqIds} onChange={e=>setReqIds(e.target.value)} placeholder="REQ-1, REQ-7"/></label>
            <div style={{ marginTop: 8 }}>
              <label>Language:
                <select value={language} onChange={e=>setLanguage(e.target.value)}>
                  <option>python</option><option>typescript</option><option>javascript</option><option>java</option><option>csharp</option>
                </select>
              </label>
              <label style={{ marginLeft: 12 }}>Framework:
                <select value={framework} onChange={e=>setFramework(e.target.value)}>
                  <option>pytest</option><option>jest</option><option>junit</option><option>nunit</option><option>robot</option><option>postman</option>
                </select>
              </label>
            </div>
            <button onClick={generate} style={{ marginTop: 8 }}>Generate Tests</button>
          </div>
        </div>
      </section>

      {suite && (
        <section style={{ border: "1px solid #ddd", padding: 16, borderRadius: 8, marginBottom: 16 }}>
          <h3>Test Suite</h3>
          <button onClick={exportCsv}>Export CSV</button>
          <pre style={{ whiteSpace: "pre-wrap", background: "#fafafa", padding: 12, borderRadius: 6, marginTop: 8 }}>
            {JSON.stringify(suite, null, 2)}
          </pre>
          <ul>
            {suite.tests?.map((t:any)=> (
              <li key={t.id}><b>{t.id}</b> — {t.title} [{t.type}/{t.priority}]</li>
            ))}
          </ul>
        </section>
      )}

      <section style={{ border: "1px solid #ddd", padding: 16, borderRadius: 8 }}>
        <h3>Logs</h3>
        <ul>{logs.map((l,i)=><li key={i}>{l}</li>)}</ul>
      </section>
    </div>
  );
}
