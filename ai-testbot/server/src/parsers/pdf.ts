import pdfParse from "pdf-parse";
import fs from "fs";

export async function parsePdf(filePath: string): Promise<string> {
  const buf = fs.readFileSync(filePath);
  const data = await pdfParse(buf);
  return data.text || "";
}
