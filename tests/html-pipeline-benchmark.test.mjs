import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  compareHtmlVariants,
  measureHtmlDirectory,
  simulateRouteVisits
} from "../scripts/benchmark_html_pipeline.mjs";

function withSiteFixture(files, run) {
  const root = mkdtempSync(path.join(os.tmpdir(), "fastfeed-html-fixture-"));
  try {
    for (const [relative, content] of Object.entries(files)) {
      const absolute = path.join(root, relative);
      mkdirSync(path.dirname(absolute), { recursive: true });
      writeFileSync(absolute, content);
    }
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function sharedCssFixture(routeNames) {
  const files = {
    "assets/site.12345678.css": "body{margin:0}",
    "assets/article.abcdefgh.css": "h1{font-size:2rem}"
  };
  for (const route of routeNames) {
    const relative = route === "/" ? "index.html" : route.replace(/^\/|\/$/g, "") + "/index.html";
    files[relative] = route === "/"
      ? '<html><head><link rel="stylesheet" href="/assets/site.12345678.css"><link rel="stylesheet" href="https://cdn.example.com/theme.css"></head><body><style>.inline{color:red}</style></body></html>'
      : '<html><head><link rel="stylesheet" href="/assets/site.12345678.css"><link rel="stylesheet" href="/assets/article.abcdefgh.css"></head><body><h1>Article</h1></body></html>';
  }
  return files;
}

test("measures route HTML, external CSS, inline styles and shared assets", () => {
  withSiteFixture(sharedCssFixture(["/", "/articles/"]), (root) => {
    const result = measureHtmlDirectory(root);
    assert.equal(result.htmlPages, 2);
    assert.deepEqual(Object.keys(result.routes), ["/", "/articles/"]);
    assert.equal(result.routes["/"].stylesheetLinkCount, 2);
    assert.equal(result.routes["/"].externalStylesheetLinkCount, 1);
    assert.equal(result.routes["/"].inlineStyleBlocks, 1);
    assert.equal(result.routes["/articles/"].stylesheetLinkCount, 2);
    assert.equal(result.routes["/articles/"].uniqueStylesheetAssets, 2);
    assert.ok(result.routes["/"].total.gzip > 0);
    assert.ok(result.routes["/articles/"].total.brotli > 0);
  });
});

test("warm repeat traversal reuses only fingerprinted CSS assets", () => {
  withSiteFixture(sharedCssFixture(["/", "/articles/"]), (root) => {
    const result = measureHtmlDirectory(root);
    const visits = simulateRouteVisits(result);
    const expectedHtml = Object.values(result.routes).reduce((sum, route) => sum + route.html.raw, 0);
    const expectedCss = Object.values(result.assets).reduce((sum, asset) => sum + asset.raw, 0);
    assert.equal(visits.coldTraversal.externalCss.raw, expectedCss);
    assert.equal(visits.warmRepeatTraversal.externalCss.raw, 0);
    assert.equal(visits.warmRepeatTraversal.html.raw, expectedHtml);
  });
});

test("does not recommend an inlining mode below five representative routes", () => {
  withSiteFixture(sharedCssFixture(["/", "/articles/"]), (root) => {
    const result = measureHtmlDirectory(root);
    const comparison = compareHtmlVariants(result, result);
    assert.equal(comparison.routeCount, 2);
    assert.equal(comparison.routeCoverageMet, false);
    assert.equal(comparison.recommendation, "insufficient_route_coverage");
    assert.equal(comparison.productionDefaultRemains, "never");
  });
});

test("requires browser validation even when route coverage reaches five", () => {
  const routes = ["/", "/news/", "/articles/", "/topics/", "/about/"];
  withSiteFixture(sharedCssFixture(routes), (root) => {
    const result = measureHtmlDirectory(root);
    const comparison = compareHtmlVariants(result, result);
    assert.equal(comparison.routeCount, 5);
    assert.equal(comparison.routeCoverageMet, true);
    assert.equal(comparison.recommendation, "browser_validation_required");
    assert.equal(comparison.productionDefaultRemains, "never");
  });
});

test("hosted Lighthouse benchmark disables the unavailable Linux sandbox", () => {
  const config = readFileSync(new URL("../lighthouserc.benchmark.cjs", import.meta.url), "utf8");
  assert.match(config, /chromeFlags:\s*"--no-sandbox --disable-dev-shm-usage"/);
});
