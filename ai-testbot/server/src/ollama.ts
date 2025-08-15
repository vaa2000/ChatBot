const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const CHAT_MODEL = process.env.CHAT_MODEL || "llama3.1:8b";

export interface ChatMessage { role: "system" | "user" | "assistant"; content: string }

export async function chat(messages: ChatMessage[], options?: { json?: boolean }) {
  // Ollama /api/chat supports "format":"json" for structured JSON-only output
  const body: any = { model: CHAT_MODEL, messages, stream: false };
  if (options?.json) body.format = "json";

  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`chat failed: ${res.status} ${res.statusText}`);
  const data = await res.json();
  return data.message?.content ?? "";
}
