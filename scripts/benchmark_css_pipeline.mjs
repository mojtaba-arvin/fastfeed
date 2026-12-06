import {
  appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync,
  readFileSync, readdirSync, rmSync, writeFileSync
} from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import postcss from "postcss";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDirectory = path.join(repositoryRoot, "dist");

function filesUnder(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...filesUnder(absolute));
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

function measureBuffers(buffers) {
  if (buffers.length === 0) return { raw: 0, gzip: 0, brotli: 0, selectorRules: 0 };
  const combined = Buffer.concat(buffers);
  let selectorRules = 0;
  for (const buffer of buffers) {
    postcss.parse(buffer.toString("utf8")).walkRules(() => { selectorRules += 1; });
  }
  return {
    raw: combined.length,
    gzip: gzipSync(combined, { level: 9 }).length,
    brotli: brotliCompressSync(combined, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 }
    }).length,
    selectorRules
  };
}

function routeForHtmlFile(root, file) {
  const relative = path.relative(root, file).split(path.sep).join("/");
  if (relative === "index.html") return "/";
  const withoutIndex = relative.replace(/(?:^|\/)index\.html$/, "").replace(/\.html$/, "");
  return "/" + withoutIndex.replace(/\/$/, "") + "/";
}

function stylesheetPathsForPage(root, htmlFile, html) {
  const pageRelative = path.relative(root, htmlFile).split(path.sep).join("/");
  const pageUrl = new URL("/" + pageRelative, "https://fastfeed.local");
  const tags = html.match(/<link\b[^>]*>/gi) ?? [];
  const files = new Set();
  for (const tag of tags) {
    const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1];
    if (!rel?.toLowerCase().split(/\s+/).includes("stylesheet")) continue;
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    const url = new URL(href, pageUrl);
    if (url.origin !== "https://fastfeed.local") continue;
    const absolute = path.resolve(root, "." + decodeURIComponent(url.pathname));
    if (!absolute.startsWith(root + path.sep)) {
      throw new Error("CSS asset escapes the build directory: " + href);
    }
    if (!existsSync(absolute)) {
      throw new Error("Linked CSS asset is missing: " + href + " (" + absolute + ")");
    }
    files.add(absolute);
  }
  return [...files].sort();
}

export function measureCssDirectory(directory) {
  const root = path.resolve(directory);
  if (!existsSync(root)) throw new Error("Build directory does not exist: " + root);
  const htmlFiles = filesUnder(root)
    .filter(file => path.extname(file).toLowerCase() === ".html")
    .sort();
  if (htmlFiles.length === 0) throw new Error("No HTML routes found under " + root);

  const uniqueAssets = new Map();
  const routes = {};
  for (const htmlFile of htmlFiles) {
    const html = readFileSync(htmlFile, "utf8");
    const cssFiles = stylesheetPathsForPage(root, htmlFile, html);
    for (const cssFile of cssFiles) {
      if (!uniqueAssets.has(cssFile)) uniqueAssets.set(cssFile, readFileSync(cssFile));
    }
    routes[routeForHtmlFile(root, htmlFile)] = {
      files: cssFiles.map(file => path.relative(root, file).split(path.sep).join("/")),
      ...measureBuffers(cssFiles.map(file => readFileSync(file)))
    };
  }
  if (uniqueAssets.size === 0) throw new Error("No site-owned stylesheet links found under " + root);

  return {
    htmlPages: htmlFiles.length,
    routes: Object.fromEntries(Object.entries(routes).sort(([a], [b]) => a.localeCompare(b))),
    uniqueAssets: {
      files: [...uniqueAssets.keys()]
        .map(file => path.relative(root, file).split(path.sep).join("/"))
        .sort(),
      ...measureBuffers([...uniqueAssets.keys()].sort().map(file => uniqueAssets.get(file)))
    }
  };
}

export function compareStages(before, after) {
  const delta = {
    raw: after.uniqueAssets.raw - before.uniqueAssets.raw,
    gzip: after.uniqueAssets.gzip - before.uniqueAssets.gzip,
    brotli: after.uniqueAssets.brotli - before.uniqueAssets.brotli
  };
  const retained = delta.gzip < 0 && delta.brotli < 0;
  return {
    recommendation: retained ? "retain" : "disable",
    delta,
    gzipSavings: Math.max(0, -delta.gzip),
    brotliSavings: Math.max(0, -delta.brotli)
  };
}

function buildVariant(configuration, outputDirectory) {
  rmSync(distDirectory, { recursive: true, force: true });
  const env = {
    ...process.env,
    NODE_ENV: "production",
    FASTFEED_PURGECSS_ENABLED: configuration.purgeCss ? "1" : "0",
    FASTFEED_CSS_MODULE_NAMES: configuration.cssModuleNames
  };
  delete env.SITE_URL;
  const started = performance.now();
  execFileSync("npm", ["run", "build"], {
    cwd: repositoryRoot, env, stdio: "inherit"
  });
  const durationMs = Math.round(performance.now() - started);
  cpSync(distDirectory, outputDirectory, { recursive: true });
  return {
    name: configuration.name,
    purgeCss: configuration.purgeCss,
    cssModuleNames: configuration.cssModuleNames,
    durationMs,
    ...measureCssDirectory(outputDirectory)
  };
}

function assertSameRoutes(variants) {
  const expected = Object.keys(variants[0].routes).sort().join("\n");
  for (const variant of variants.slice(1)) {
    const actual = Object.keys(variant.routes).sort().join("\n");
    if (actual !== expected) {
      throw new Error(
        "Route set changed between CSS benchmark builds (" + variants[0].name + " vs " + variant.name + ")"
      );
    }
  }
}

function appendSummary(report) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  const variants = Object.values(report.variants);
  const lines = [
    "## Production CSS pipeline benchmark",
    "",
    "| Build | Raw bytes | gzip bytes | Brotli bytes | Selector rules | Build ms |",
    "| --- | ---: | ---: | ---: | ---: | ---: |"
  ];
  for (const variant of variants) {
    lines.push(
      "| " + variant.name + " | " + variant.uniqueAssets.raw + " | " +
      variant.uniqueAssets.gzip + " | " + variant.uniqueAssets.brotli + " | " +
      variant.uniqueAssets.selectorRules + " | " + variant.durationMs + " |"
    );
  }
  lines.push(
    "",
    "### Optimization decisions",
    "- PurgeCSS: **" + report.decisions.purgeCss.recommendation + "** (gzip " +
      report.decisions.purgeCss.delta.gzip + " B, Brotli " + report.decisions.purgeCss.delta.brotli + " B).",
    "- Short CSS Module identifiers: **" + report.decisions.cssModuleNames.recommendation + "** (gzip " +
      report.decisions.cssModuleNames.delta.gzip + " B, Brotli " + report.decisions.cssModuleNames.delta.brotli + " B).",
    "",
    "### Route-level compressed transfer bytes",
    "| Route | Baseline gzip/Brotli | Purged readable gzip/Brotli | Purged short gzip/Brotli |",
    "| --- | ---: | ---: | ---: |"
  );
  for (const route of Object.keys(report.variants.baseline.routes)) {
    const baseline = report.variants.baseline.routes[route];
    const purged = report.variants.purgedReadable.routes[route];
    const shortNames = report.variants.purgedShort.routes[route];
    lines.push(
      "| " + route + " | " + baseline.gzip + "/" + baseline.brotli + " | " +
      purged.gzip + "/" + purged.brotli + " | " + shortNames.gzip + "/" + shortNames.brotli + " |"
    );
  }
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}

function main() {
  const benchmarkRoot = mkdtempSync(path.join(os.tmpdir(), "fastfeed-css-benchmark-"));
  try {
    const baseline = buildVariant(
      { name: "baseline", purgeCss: false, cssModuleNames: "readable" },
      path.join(benchmarkRoot, "baseline")
    );
    const purgedReadable = buildVariant(
      { name: "purged-readable", purgeCss: true, cssModuleNames: "readable" },
      path.join(benchmarkRoot, "purged-readable")
    );
    const purgedShort = buildVariant(
      { name: "purged-short", purgeCss: true, cssModuleNames: "short" },
      path.join(benchmarkRoot, "purged-short")
    );
    assertSameRoutes([baseline, purgedReadable, purgedShort]);

    const report = {
      schemaVersion: 1,
      sourceSha: process.env.SOURCE_SHA ?? process.env.GITHUB_SHA ?? null,
      runId: process.env.GITHUB_RUN_ID ?? null,
      workflow: process.env.GITHUB_WORKFLOW ?? null,
      eventName: process.env.GITHUB_EVENT_NAME ?? null,
      nodeVersion: process.version,
      platform: process.platform,
      architecture: process.arch,
      variants: { baseline, purgedReadable, purgedShort },
      decisions: {
        purgeCss: compareStages(baseline, purgedReadable),
        cssModuleNames: compareStages(purgedReadable, purgedShort)
      }
    };
    const artifactDirectory = path.join(repositoryRoot, "artifacts");
    mkdirSync(artifactDirectory, { recursive: true });
    writeFileSync(
      path.join(artifactDirectory, "css-pipeline-benchmark.json"),
      JSON.stringify(report, null, 2) + "\n"
    );
    appendSummary(report);
    process.stdout.write(JSON.stringify(report.decisions, null, 2) + "\n");
  } finally {
    rmSync(benchmarkRoot, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    process.stderr.write((error.stack ?? error) + "\n");
    process.exitCode = 1;
  }
}
