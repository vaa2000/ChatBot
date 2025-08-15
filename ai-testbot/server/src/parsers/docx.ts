import mammoth from "mammoth";
import fs from "fs";

export async function parseDocx(filePath: string): Promise<string> {
  const buf = fs.readFileSync(filePath);
  const res = await mammoth.extractRawText({ buffer: buf });
  return res.value || "";
}
