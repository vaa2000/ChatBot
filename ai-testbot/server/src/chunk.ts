export function extractReqIds(text: string): string[] {
  const set = new Set<string>();
  const re = /(REQ[-_\s]?\d{1,5})/gi;
  let m;
  while ((m = re.exec(text)) !== null) set.add(m[1].toUpperCase().replace(/\s+/g,"").replace("_","-"));
  return [...set];
}

export function splitIntoChunks(text: string, opts?: { maxChars?: number; overlap?: number }) {
  const maxChars = opts?.maxChars ?? 1800;
  const overlap = opts?.overlap ?? 120;

  // try to keep headings with content
  const parts = text.split(/\n(?=#|\d+\.)/g); // naive, works ok for MVP
  const chunks: string[] = [];
  let buf = "";

  const pushBuf = () => {
    if (buf.trim().length) chunks.push(buf.trim());
    buf = "";
  };

  for (const p of parts) {
    if ((buf + "\n" + p).length > maxChars) {
      // flush with overlap
      const out = (buf || p).slice(0, maxChars);
      chunks.push(out);
      const tail = out.slice(-overlap);
      buf = tail + p.slice(0, maxChars - tail.length);
    } else {
      buf += (buf ? "\n" : "") + p;
    }
  }
  if (buf.trim()) pushBuf();

  // if still too long, hard wrap
  const normalized: string[] = [];
  for (const c of chunks) {
    if (c.length <= maxChars) normalized.push(c);
    else {
      for (let i = 0; i < c.length; i += maxChars - overlap) {
        normalized.push(c.slice(i, i + maxChars));
      }
    }
  }
  return normalized;
}
