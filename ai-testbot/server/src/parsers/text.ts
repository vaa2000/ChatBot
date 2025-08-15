import fs from "fs";
export async function parseText(filePath: string) {
  return fs.readFileSync(filePath, "utf8");
}
