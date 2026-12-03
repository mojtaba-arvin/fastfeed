import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";

const extensions = new Set([".html", ".css", ".js", ".svg", ".json", ".xml", ".webp", ".avif", ".png", ".jpg", ".jpeg", ".woff", ".woff2"]);

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(absolute));
    else if (entry.isFile() && extensions.has(path.extname(entry.name).toLowerCase())) files.push(absolute);
  }
  return files;
}

export async function measureDirectory(directory) {
  const root = path.resolve(directory);
  const info = await stat(root);
  if (!info.isDirectory()) throw new Error(`Not a directory: ${root}`);
  const files = await filesUnder(root);
  const rows = [];
  for (const file of files.sort()) {
    const bytes = await readFile(file);
    rows.push({
      file: path.relative(root, file).split(path.sep).join("/"),
      raw: bytes.length,
      gzip: gzipSync(bytes, { level: 9 }).length,
      brotli: brotliCompressSync(bytes, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 11 }
      }).length
    });
  }
  const total = rows.reduce((sum, row) => ({
    raw: sum.raw + row.raw,
    gzip: sum.gzip + row.gzip,
    brotli: sum.brotli + row.brotli
  }), { raw: 0, gzip: 0, brotli: 0 });
  return { files: rows, total };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const directory = process.argv[2] ?? "dist";
  const result = await measureDirectory(directory);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\\n`);
}
