import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDirectory = path.join(repositoryRoot, "dist");
const benchmarkOutputDirectory = path.join(repositoryRoot, "artifacts", "html-pipeline");
const minimumRepresentativeRoutes = 5;

function zeroMetrics() {
  return { raw: 0, gzip: 0, brotli: 0 };
}

function measureBuffer(buffer) {
  return {
    raw: buffer.length,
    gzip: gzipSync(buffer, { level: 9 }).length,
    brotli: brotliCompressSync(buffer, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 }
    }).length
  };
}

function addMetrics(left, right) {
  return {
    raw: left.raw + right.raw,
    gzip: left.gzip + right.gzip,
    brotli: left.brotli + right.brotli
  };
}

function subtractMetrics(left, right) {
  return {
    raw: left.raw - right.raw,
    gzip: left.gzip - right.gzip,
    brotli: left.brotli - right.brotli
  };
}

function filesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(absolute) : [absolute];
  }).sort();
}

function routeForHtmlFile(root, file) {
  const relative = path.relative(root, file).split(path.sep).join("/");
  if (["404.html", "500.html", "404/index.html", "500/index.html"].includes(relative)) {
    return null;
  }
  if (relative === "index.html") return "/";
  const withoutIndex = relative
    .replace(/(?:^|\/)index\.html$/, "")
    .replace(/\.html$/, "")
    .replace(/^\/+|\/+$/g, "");
  return withoutIndex ? "/" + withoutIndex + "/" : "/";
}

function stylesheetAssetsForPage(root, route, html) {
  const routeUrl = new URL(route, "https://fastfeed.local");
  const tags = html.match(/<link\b[^>]*>/gi) ?? [];
  const assets = new Set();
  let stylesheetLinkCount = 0;
  let externalStylesheetLinkCount = 0;

  for (const tag of tags) {
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!rel?.toLowerCase().split(/\s+/).includes("stylesheet")) continue;
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) continue;

    const url = new URL(href, routeUrl);
    stylesheetLinkCount += 1;
    if (url.origin !== "https://fastfeed.local") {
      externalStylesheetLinkCount += 1;
      continue;
    }

    const absolute = path.resolve(root, "." + decodeURIComponent(url.pathname));
    const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
    if (!absolute.startsWith(rootPrefix)) {
      throw new Error("Stylesheet path escapes the generated site: " + href);
    }
    if (!existsSync(absolute)) {
      throw new Error("Generated HTML references a missing stylesheet: " + href);
    }
    assets.add(path.relative(root, absolute).split(path.sep).join("/"));
  }

  return { stylesheetLinkCount, externalStylesheetLinkCount, assets: [...assets].sort() };
}

function isFingerprintCssAsset(assetPath) {
  return /[.-][A-Za-z0-9_-]{8,}\.css$/i.test(path.basename(assetPath));
}

export function measureHtmlDirectory(directory) {
  const root = path.resolve(directory);
  const htmlFiles = filesUnder(root).filter((file) => file.endsWith(".html"));
  const routes = {};
  const assets = {};

  for (const htmlFile of htmlFiles) {
    const route = routeForHtmlFile(root, htmlFile);
    if (route === null) continue;
    if (routes[route]) throw new Error("Duplicate generated route: " + route);

    const htmlBuffer = readFileSync(htmlFile);
    const html = htmlBuffer.toString("utf8");
    const { stylesheetLinkCount, externalStylesheetLinkCount, assets: cssAssets } =
      stylesheetAssetsForPage(root, route, html);
    let cssMetrics = zeroMetrics();

    for (const assetPath of cssAssets) {
      if (!assets[assetPath]) {
        const absolute = path.join(root, ...assetPath.split("/"));
        assets[assetPath] = {
          ...measureBuffer(readFileSync(absolute)),
          cacheable: isFingerprintCssAsset(assetPath)
        };
      }
      cssMetrics = addMetrics(cssMetrics, assets[assetPath]);
    }

    const htmlMetrics = measureBuffer(htmlBuffer);
    routes[route] = {
      html: htmlMetrics,
      externalCss: cssMetrics,
      total: addMetrics(htmlMetrics, cssMetrics),
      stylesheetLinkCount,
      externalStylesheetLinkCount,
      uniqueStylesheetAssets: cssAssets.length,
      inlineStyleBlocks: (html.match(/<style\b/gi) ?? []).length,
      cssAssets
    };
  }

  if (Object.keys(routes).length === 0) {
    throw new Error("No representative HTML routes were found in " + root);
  }

  return {
    htmlPages: Object.keys(routes).length,
    routes: Object.fromEntries(Object.entries(routes).sort(([a], [b]) => a.localeCompare(b))),
    assets: Object.fromEntries(Object.entries(assets).sort(([a], [b]) => a.localeCompare(b)))
  };
}

export function simulateRouteVisits(measurement) {
  const cachedAssets = new Set();
  const routeNames = Object.keys(measurement.routes).sort();

  function traverse() {
    let html = zeroMetrics();
    let externalCss = zeroMetrics();

    for (const routeName of routeNames) {
      const route = measurement.routes[routeName];
      html = addMetrics(html, route.html);

      for (const assetPath of route.cssAssets) {
        const asset = measurement.assets[assetPath];
        if (asset.cacheable && cachedAssets.has(assetPath)) continue;
        externalCss = addMetrics(externalCss, asset);
        if (asset.cacheable) cachedAssets.add(assetPath);
      }
    }

    return { html, externalCss, total: addMetrics(html, externalCss) };
  }

  return {
    coldTraversal: traverse(),
    warmRepeatTraversal: traverse(),
    cacheModel: "Only fingerprinted CSS asset URLs are reused across route visits; HTML revalidation, 304 sizes, browser paint/hydration and real network timing are not simulated."
  };
}

export function compareHtmlVariants(neverMeasurement, autoMeasurement, minimumRoutes = minimumRepresentativeRoutes) {
  const neverRoutes = Object.keys(neverMeasurement.routes).sort();
  const autoRoutes = Object.keys(autoMeasurement.routes).sort();
  if (JSON.stringify(neverRoutes) !== JSON.stringify(autoRoutes)) {
    throw new Error("The auto and never builds emitted different route sets");
  }

  const neverVisits = simulateRouteVisits(neverMeasurement);
  const autoVisits = simulateRouteVisits(autoMeasurement);
  const sumRouteMetric = (measurement, key) => Object.values(measurement.routes)
    .reduce((sum, route) => sum + route[key], 0);
  const routeCount = neverRoutes.length;
  const routeCoverageMet = routeCount >= minimumRoutes;

  return {
    routeCount,
    minimumRepresentativeRoutes: minimumRoutes,
    routeCoverageMet,
    routePaths: neverRoutes,
    never: neverVisits,
    auto: autoVisits,
    deltaAutoMinusNever: {
      coldTraversal: subtractMetrics(autoVisits.coldTraversal.total, neverVisits.coldTraversal.total),
      warmRepeatTraversal: subtractMetrics(autoVisits.warmRepeatTraversal.total, neverVisits.warmRepeatTraversal.total),
      stylesheetLinkCount: sumRouteMetric(autoMeasurement, "stylesheetLinkCount") -
        sumRouteMetric(neverMeasurement, "stylesheetLinkCount"),
      externalStylesheetLinkCount: sumRouteMetric(autoMeasurement, "externalStylesheetLinkCount") -
        sumRouteMetric(neverMeasurement, "externalStylesheetLinkCount"),
      inlineStyleBlocks: sumRouteMetric(autoMeasurement, "inlineStyleBlocks") -
        sumRouteMetric(neverMeasurement, "inlineStyleBlocks")
    },
    recommendation: routeCoverageMet ? "browser_validation_required" : "insufficient_route_coverage",
    productionDefaultRemains: "never"
  };
}

function buildVariant(mode) {
  rmSync(distDirectory, { recursive: true, force: true });
  const env = {
    ...process.env,
    NODE_ENV: "production",
    FASTFEED_CSS_MODULE_NAMES: "readable",
    FASTFEED_PURGECSS_ENABLED: "0",
    FASTFEED_INLINE_STYLESHEETS: mode,
    FASTFEED_BENCHMARK_INCLUDE_DRAFTS: "1",
    SITE_URL: "https://fastfeed.example"
  };

  const started = performance.now();
  execFileSync("npm", ["run", "build"], {
    cwd: repositoryRoot,
    env,
    stdio: "inherit"
  });
  const buildDurationMs = Math.round(performance.now() - started);
  const outputDirectory = path.join(benchmarkOutputDirectory, mode);
  rmSync(outputDirectory, { recursive: true, force: true });
  mkdirSync(benchmarkOutputDirectory, { recursive: true });
  cpSync(distDirectory, outputDirectory, { recursive: true });
  return {
    mode,
    buildDurationMs,
    outputDirectory: path.relative(repositoryRoot, outputDirectory),
    measurement: measureHtmlDirectory(distDirectory)
  };
}

function main() {
  rmSync(benchmarkOutputDirectory, { recursive: true, force: true });
  const never = buildVariant("never");
  const auto = buildVariant("auto");
  const comparison = compareHtmlVariants(never.measurement, auto.measurement);
  const packageJson = JSON.parse(readFileSync(path.join(repositoryRoot, "package.json"), "utf8"));
  const report = {
    schemaVersion: 1,
    benchmark: "astro-inline-stylesheets",
    sourceSha: process.env.SOURCE_SHA ?? process.env.GITHUB_SHA ?? null,
    runId: process.env.GITHUB_RUN_ID ?? null,
    workflow: process.env.GITHUB_WORKFLOW ?? null,
    eventName: process.env.GITHUB_EVENT_NAME ?? null,
    toolchain: {
      node: process.version,
      astro: packageJson.dependencies?.astro ?? null,
      platform: os.platform(),
      architecture: os.arch()
    },
    defaultMode: "never",
    productionDefaultChanged: false,
    benchmarkSiteUrl: "https://fastfeed.example",
    productionRoutes: ["/", "/articles/", "/articles/static-first-publishing/"],
    productionRouteCount: 3,
    benchmarkFixtureRoutes: ["/articles/benchmark-long-form/", "/articles/benchmark-rtl-accessibility/"],
    benchmarkFixtureRouteCount: 2,
    variantOutputDirectories: {
      never: "artifacts/html-pipeline/never",
      auto: "artifacts/html-pipeline/auto"
    },
    variants: {
      never: { buildDurationMs: never.buildDurationMs, measurement: never.measurement },
      auto: { buildDurationMs: auto.buildDurationMs, measurement: auto.measurement }
    },
    comparison,
    limitations: [
      "Static generated-output measurement; no browser paint, hydration or real network timing.",
      "Warm-cache model reuses only fingerprinted CSS assets; HTML revalidation is not simulated.",
      "Two benchmark-only draft articles are included only when FASTFEED_BENCHMARK_INCLUDE_DRAFTS=1; normal production builds exclude them.",
      "Browser DOM equivalence and Lighthouse audits are separate exact-head CI steps.",
      "No HTML minifier or new package dependency is installed."
    ]
  };

  const artifactsDirectory = path.join(repositoryRoot, "artifacts");
  mkdirSync(artifactsDirectory, { recursive: true });
  const reportPath = path.join(artifactsDirectory, "html-pipeline-benchmark.json");
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");

  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      [
        "## Astro inline stylesheet benchmark",
        "",
        "- Source SHA: " + (report.sourceSha ?? "unknown"),
        "- Routes measured: " + comparison.routeCount + " (minimum: " + comparison.minimumRepresentativeRoutes + ")",
        "- Production routes: " + report.productionRouteCount + "; benchmark-only fixture routes: " + report.benchmarkFixtureRouteCount,
        "- Benchmark-only fixture routes: " + report.benchmarkFixtureRoutes.join(", "),
        "- Recommendation: " + comparison.recommendation,
        "- Production default: never (unchanged)",
        "- Auto minus never, cold Brotli bytes: " + comparison.deltaAutoMinusNever.coldTraversal.brotli,
        "- Auto minus never, warm-repeat Brotli bytes: " + comparison.deltaAutoMinusNever.warmRepeatTraversal.brotli,
        "",
        "Browser and semantic validation are still required before changing the production default.",
        ""
      ].join("\n")
    );
  }

  if (!comparison.routeCoverageMet) {
    process.stderr.write("HTML benchmark route coverage is insufficient; expected at least " + comparison.minimumRepresentativeRoutes + " routes.\n");
    process.exitCode = 1;
  }

  console.log(JSON.stringify({
    reportPath,
    routeCount: comparison.routeCount,
    recommendation: comparison.recommendation,
    deltaAutoMinusNever: comparison.deltaAutoMinusNever
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
