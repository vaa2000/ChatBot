import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'
import fs from 'fs'

// ---------- Types ----------
export type DocType = "srs" | "sdd" | "code" | "text"

export interface Document {
  id: string
  filename: string
  docType: DocType
  mime: string
  createdAt: string
}

export interface Chunk {
  id: string
  docId: string
  ord: number
  text: string
  meta: Record<string, any>
  embedding: number[]
}

interface DBData {
  documents: Document[]
  chunks: Chunk[]
}

// ---------- LowDB Setup ----------
const DB_FILE = process.env.DB_FILE || './rag.json'

// Ensure file exists
if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(DB_FILE, JSON.stringify({ documents: [], chunks: [] }, null, 2))
}

const adapter = new JSONFile<DBData>(DB_FILE)
const db = new Low<DBData>(adapter, { documents: [], chunks: [] })

// Load database
await db.read()

// ---------- Store Class ----------
class Store {
  async insertDoc(doc: Document) {
    db.data!.documents.push(doc)
    await db.write()
  }

  async insertChunks(chunks: Chunk[]) {
    db.data!.chunks.push(
      ...chunks.map(c => ({
        ...c,
        meta: c.meta || {},
        embedding: c.embedding || []
      }))
    )
    await db.write()
  }

  listDocs(): Document[] {
    return [...(db.data?.documents || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  }

  getAllChunks(docIds?: string[]): Chunk[] {
    let chunks = db.data?.chunks || []
    if (docIds && docIds.length) {
      chunks = chunks.filter(c => docIds.includes(c.docId))
    }
    return chunks.sort((a, b) => a.ord - b.ord)
  }
}

export const store = new Store()
