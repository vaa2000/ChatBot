const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const EMBED_MODEL = process.env.EMBED_MODEL || "nomic-embed-text";

export async function embed(texts: string[]): Promise<number[][]> {
  const res = await fetch(`${OLLAMA_HOST}/api/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: EMBED_MODEL, input: texts })
  });
  if (!res.ok) throw new Error(`embeddings failed: ${res.status} ${res.statusText}`);
  const data = await res.json();
  // Ollama returns { embeddings: number[][] }
  return data.embeddings;
}
