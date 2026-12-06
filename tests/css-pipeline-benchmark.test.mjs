import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { compareStages, measureCssDirectory } from "../scripts/benchmark_css_pipeline.mjs";

function withFixture(run) {
  const root = mkdtempSync(path.join(os.tmpdir(), "fastfeed-css-metrics-test-"));
  try {
    mkdirSync(path.join(root, "_astro"), { recursive: true });
    mkdirSync(path.join(root, "articles", "example"), { recursive: true });
    writeFileSync(path.join(root, "index.html"), '<html><head><link rel="stylesheet" href="/_astro/home.css"></head></html>');
    writeFileSync(path.join(root, "articles", "example", "index.html"), '<html><head><link rel="stylesheet" href="/_astro/home.css"><link rel="stylesheet" href="/_astro/article.css"></head></html>');
    writeFileSync(path.join(root, "_astro", "home.css"), "body{margin:0}.wordmark{font-weight:700}");
    writeFileSync(path.join(root, "_astro", "article.css"), ".article-title{font-size:2rem}");
    writeFileSync(path.join(root, "_astro", "unlinked.css"), ".unused{display:none}");
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("measures only CSS actually linked by built editorial routes", () => {
  withFixture(root => {
    const result = measureCssDirectory(root);
    assert.equal(result.htmlPages, 2);
    assert.deepEqual(Object.keys(result.routes), ["/", "/articles/example/"]);
    assert.equal(result.routes["/"].files.length, 1);
    assert.equal(result.routes["/articles/example/"].files.length, 2);
    assert.deepEqual(result.uniqueAssets.files, ["_astro/article.css", "_astro/home.css"]);
    assert.equal(result.uniqueAssets.selectorRules, 3);
    assert.ok(result.uniqueAssets.gzip > 0);
    assert.ok(result.uniqueAssets.brotli > 0);
  });
});

test("retains an optimization only when both compressed formats improve", () => {
  const before = { uniqueAssets: { raw: 100, gzip: 80, brotli: 70 } };
  const after = { uniqueAssets: { raw: 90, gzip: 70, brotli: 60 } };
  const result = compareStages(before, after);
  assert.equal(result.recommendation, "retain");
  assert.deepEqual(result.delta, { raw: -10, gzip: -10, brotli: -10 });
});

test("recommends disabling a stage when compressed bytes do not both decrease", () => {
  const before = { uniqueAssets: { raw: 100, gzip: 80, brotli: 70 } };
  const after = { uniqueAssets: { raw: 90, gzip: 79, brotli: 70 } };
  const result = compareStages(before, after);
  assert.equal(result.recommendation, "disable");
  assert.equal(result.delta.gzip, -1);
  assert.equal(result.delta.brotli, 0);
});
