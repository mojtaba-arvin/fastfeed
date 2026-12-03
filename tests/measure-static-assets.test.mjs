import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { measureDirectory } from "../scripts/measure_static_assets.mjs";

test("measures raw gzip and brotli bytes for production assets", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "fastfeed-assets-"));
  try {
    await mkdir(path.join(root, "_astro"));
    await writeFile(path.join(root, "index.html"), "<html><body>FastFeed</body></html>");
    await writeFile(path.join(root, "_astro", "site.css"), "body { color: red; }");
    await writeFile(path.join(root, "ignored.bin"), Buffer.from([0, 1, 2]));
    const result = await measureDirectory(root);
    assert.equal(result.files.length, 2);
    assert.ok(result.total.raw > 0);
    assert.ok(result.total.gzip > 0);
    assert.ok(result.total.brotli > 0);
    assert.ok(result.files.every((row) => row.raw > 0 && row.gzip > 0 && row.brotli > 0));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
