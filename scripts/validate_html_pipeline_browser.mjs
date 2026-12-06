import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { fileURLToPath, pathToFileURL } from "node:url";
import { measureHtmlDirectory, simulateRouteVisits } from "./benchmark_html_pipeline.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const variantsRoot = path.join(repositoryRoot, "artifacts", "html-pipeline");
const routes = [
  "/",
  "/articles/",
  "/articles/static-first-publishing/",
  "/articles/benchmark-long-form/",
  "/articles/benchmark-rtl-accessibility/"
];
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

function startStaticServer(directory) {
  const root = path.resolve(directory);
  const server = createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? "/", "http://127.0.0.1").pathname);
    } catch {
      response.writeHead(400).end("bad request");
      return;
    }

    let file = path.resolve(root, "." + pathname);
    if (file !== root && !file.startsWith(root + path.sep)) {
      response.writeHead(403).end("forbidden");
      return;
    }
    try {
      if (statSync(file).isDirectory()) file = path.join(file, "index.html");
    } catch {
      // The 404 path is handled below.
    }
    if (!existsSync(file)) {
      response.writeHead(404).end("not found");
      return;
    }
    response.setHeader("Content-Type", mimeTypes[path.extname(file).toLowerCase()] ?? "application/octet-stream");
    createReadStream(file).on("error", () => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    }).pipe(response);
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function stripCssDelivery(html) {
  return html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<link\b(?=[^>]*\bhref=["'][^"']+\.css(?:\?[^"']*)?["'])[^>]*>/gi, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

function assertRouteSemantics(route, html, preText = "") {
  if (!/<html\b[^>]*\blang="en"/i.test(html)) {
    throw new Error(route + ": missing document language");
  }
  const canonical = html.match(/<link\b[^>]*\brel="canonical"[^>]*>/i)?.[0];
  if (!canonical || !canonical.includes("https://fastfeed.example/")) {
    throw new Error(route + ": missing absolute canonical URL");
  }
  if (!/<meta\b[^>]*\bproperty="og:title"[^>]*>/i.test(html) ||
      !/<meta\b[^>]*\bproperty="og:description"[^>]*>/i.test(html) ||
      !/<meta\b[^>]*\bproperty="og:url"[^>]*>/i.test(html)) {
    throw new Error(route + ": Open Graph title/description metadata missing");
  }

  if (route.startsWith("/articles/") && route !== "/articles/") {
    const jsonLd = html.match(/<script\b(?=[^>]*\btype="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/i)?.[1];
    if (!jsonLd) throw new Error(route + ": Article JSON-LD missing");
    const structured = JSON.parse(jsonLd);
    if (structured["@type"] !== "Article" || !structured.mainEntityOfPage) {
      throw new Error(route + ": Article JSON-LD is incomplete");
    }
  }

  if (route === "/articles/benchmark-long-form/") {
    if (!preText.includes('  return "  preserve spaces  ";')) {
      throw new Error(route + ": whitespace-sensitive code block changed");
    }
  }
  if (route === "/articles/benchmark-rtl-accessibility/") {
    if (!/dir="rtl"/i.test(html) || !/lang="fa"/i.test(html) || !/[\u0600-\u06FF]/u.test(html)) {
      throw new Error(route + ": Persian RTL content was not preserved");
    }
    if (!/<form\b[^>]*aria-label="Benchmark feedback form"/i.test(html) ||
        !/\brequired(?:=""|\s|>)/i.test(html) ||
        !/\bdisabled(?:=""|\s|>)/i.test(html) ||
        !/\bchecked(?:=""|\s|>)/i.test(html)) {
      throw new Error(route + ": form or boolean attributes were not preserved");
    }
    if (!/<svg\b/i.test(html) || !/role="img"/i.test(html) ||
        !/aria-labelledby="benchmark-svg-title"/i.test(html)) {
      throw new Error(route + ": accessible SVG semantics were not preserved");
    }
    const fixtureScript = html.match(/<script\b(?=[^>]*\btype="application\/json")(?=[^>]*\bid="benchmark-script-fixture")[^>]*>([\s\S]*?)<\/script>/i)?.[1];
    if (!fixtureScript || JSON.parse(fixtureScript).preserve !== "line one\nline two") {
      throw new Error(route + ": inert JSON script fixture was changed");
    }
  }

  const executableScripts = [...html.matchAll(/<script\b([^>]*)>/gi)]
    .filter(([, attrs]) => !/\btype=["']application\/(?:ld\+json|json)["']/i.test(attrs));
  if (executableScripts.length > 0) {
    throw new Error(route + ": unexpected executable client script was introduced");
  }
}

async function measureVariant(name) {
  const directory = path.join(variantsRoot, name);
  if (!existsSync(directory)) throw new Error("Missing benchmark build directory: " + directory);
  const { server, port } = await startStaticServer(directory);
  const profile = mkdtempSync(path.join(os.tmpdir(), "fastfeed-chrome-profile-"));
  const snapshots = {};
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: process.env.CHROME_BIN || "google-chrome",
      headless: "shell",
      userDataDir: profile,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-background-networking",
        "--disable-extensions",
        "--disable-features=AudioServiceOutOfProcess,MediaRouter,GlobalMediaControls",
        "--no-first-run"
      ],
      timeout: 60000,
      protocolTimeout: 30000
    });
    const page = await browser.newPage();
    for (const route of routes) {
      const url = "http://127.0.0.1:" + port + route;
      const response = await fetch(url);
      if (!response.ok) throw new Error(name + " " + route + " returned HTTP " + response.status);
      const navigation = await page.goto(url, { waitUntil: "load", timeout: 30000 });
      if (!navigation || !navigation.ok()) {
        throw new Error(name + " " + route + " browser navigation failed: " + (navigation?.status() ?? "no response"));
      }
      const html = await page.content();
      const preText = route === "/articles/benchmark-long-form/"
        ? await page.$eval("pre", element => element.textContent ?? "")
        : "";
      assertRouteSemantics(route, html, preText);
      const domSnapshot = await page.evaluate(() => {
        const preserveTags = new Set(["PRE", "CODE", "TEXTAREA", "SCRIPT", "TITLE", "SVG"]);
        const blockDisplays = new Set(["block", "flow-root", "flex", "grid", "table", "table-row", "table-cell", "table-caption", "list-item"]);
        const isBlockDisplay = (display) => blockDisplays.has(display) || display.startsWith("table-");
        const isInlineElement = (node) => {
          if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
          const display = getComputedStyle(node).display;
          return display !== "none" && !isBlockDisplay(display);
        };
        const snapshotNode = (node, preserveText = false) => {
          if (node.nodeType === Node.COMMENT_NODE) return null;
          if (node.nodeType === Node.TEXT_NODE) {
            const raw = node.nodeValue ?? "";
            if (preserveText) return { type: "text", text: raw };
            const siblings = Array.from(node.parentNode?.childNodes ?? []);
            const index = siblings.indexOf(node);
            const previous = siblings.slice(0, index).reverse().find((item) => item.nodeType !== Node.COMMENT_NODE);
            const next = siblings.slice(index + 1).find((item) => item.nodeType !== Node.COMMENT_NODE);
            if (!raw.trim()) {
              return isInlineElement(previous) && isInlineElement(next)
                ? { type: "text", text: " " }
                : null;
            }
            let normalized = raw.replace(/\\s+/g, " ");
            const parent = node.parentElement;
            if (parent && isBlockDisplay(getComputedStyle(parent).display)) {
              const previousBlock = previous?.nodeType === Node.ELEMENT_NODE && isBlockDisplay(getComputedStyle(previous).display);
              const nextBlock = next?.nodeType === Node.ELEMENT_NODE && isBlockDisplay(getComputedStyle(next).display);
              if (!previous || previousBlock) normalized = normalized.replace(/^ /, "");
              if (!next || nextBlock) normalized = normalized.replace(/ $/, "");
            }
            return { type: "text", text: normalized };
          }
          if (node.nodeType !== Node.ELEMENT_NODE) return null;
          const tag = node.tagName.toUpperCase();
          if (tag === "STYLE") return null;
          if (tag === "LINK" && (node.getAttribute("rel") ?? "").toLowerCase().split(/\\s+/).includes("stylesheet")) return null;
          const attributes = Array.from(node.attributes).map((attribute) => {
            let value = attribute.value;
            if (tag === "META" && attribute.name.toLowerCase() === "content" &&
                (node.getAttribute("name") ?? "").toLowerCase() === "viewport") {
              value = value.split(",").map((part) => part.trim()).join(",");
            }
            return [attribute.name.toLowerCase(), value];
          }).sort((left, right) => left[0].localeCompare(right[0]));
          const preserveChildren = preserveText || preserveTags.has(tag);
          return {
            type: "element",
            tag: tag.toLowerCase(),
            attributes,
            children: Array.from(node.childNodes)
              .map((child) => snapshotNode(child, preserveChildren))
              .filter(Boolean)
          };
        };
        const doctype = document.doctype
          ? { name: document.doctype.name, publicId: document.doctype.publicId, systemId: document.doctype.systemId }
          : null;
        return JSON.stringify({ doctype, root: snapshotNode(document.documentElement) });
      });
      const semanticHtml = stripCssDelivery(html);
      snapshots[route] = {
        sha256: createHash("sha256").update(semanticHtml).digest("hex"),
        html: semanticHtml,
        domSnapshot,
        domSha256: createHash("sha256").update(domSnapshot).digest("hex")
      };
    }
    await page.close();
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    rmSync(profile, { recursive: true, force: true });
  }
  return snapshots;
}


function htmlFilesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? htmlFilesUnder(absolute) : [absolute];
  }).filter((file) => file.endsWith(".html")).sort();
}

function metricDelta(after, before) {
  return {
    raw: after.raw - before.raw,
    gzip: after.gzip - before.gzip,
    brotli: after.brotli - before.brotli
  };
}

async function runHtmlMinifierExperiment(neverSnapshots) {
  const enabled = process.env.GITHUB_ACTIONS === "true" && (
    process.env.GITHUB_HEAD_REF === "perf/issue-25-benchmark-maintained-html-minifier" ||
    process.env.FASTFEED_RUN_HTML_MINIFIER_BENCHMARK === "1"
  );
  if (!enabled) {
    return {
      status: "skipped",
      reason: "Issue #25 experiment runs only on its dedicated GitHub Actions branch; local runs never install packages.",
      productionDependencyAdded: false,
      productionDefaultChanged: false
    };
  }

  const evidenceDirectory = path.join(variantsRoot, "minifier-evidence");
  const minifierDirectory = path.join(variantsRoot, "minifier");
  const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), "fastfeed-html-minifier-"));
  mkdirSync(evidenceDirectory, { recursive: true });

  try {
    writeFileSync(
      path.join(temporaryDirectory, "package.json"),
      JSON.stringify({
        name: "fastfeed-html-minifier-experiment",
        version: "0.0.0",
        private: true,
        dependencies: { "html-minifier": "5.5.2" }
      }, null, 2) + "\n"
    );

    execFileSync("npm", [
      "install", "--prefix", temporaryDirectory,
      "--ignore-scripts", "--no-audit", "--no-fund"
    ], {
      cwd: repositoryRoot,
      stdio: "inherit",
      timeout: 120000
    });

    const packagePath = path.join(temporaryDirectory, "node_modules", "html-minifier", "package.json");
    const packageMetadata = JSON.parse(readFileSync(packagePath, "utf8"));
    if (packageMetadata.version !== "5.5.2") {
      throw new Error("Expected html-minifier@5.5.2, received " + packageMetadata.version);
    }
    const lifecycleScripts = Object.keys(packageMetadata.scripts ?? {})
      .filter((name) => ["preinstall", "install", "postinstall"].includes(name));
    if (lifecycleScripts.length > 0) {
      throw new Error("Unexpected package lifecycle scripts: " + lifecycleScripts.join(", "));
    }

    const lockPath = path.join(temporaryDirectory, "package-lock.json");
    const lockText = readFileSync(lockPath, "utf8");
    const lock = JSON.parse(lockText);
    const lockSha256 = createHash("sha256").update(lockText).digest("hex");
    writeFileSync(path.join(evidenceDirectory, "package-lock.json"), lockText);

    let auditReport;
    try {
      const auditText = execFileSync("npm", [
        "audit", "--prefix", temporaryDirectory, "--json"
      ], {
        cwd: repositoryRoot,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 120000
      });
      auditReport = JSON.parse(auditText);
    } catch (error) {
      const auditText = String(error.stdout ?? "") + String(error.stderr ?? "");
      try {
        auditReport = JSON.parse(auditText);
      } catch {
        auditReport = { raw: auditText.slice(0, 5000) };
      }
    }
    writeFileSync(
      path.join(evidenceDirectory, "dependency-audit.json"),
      JSON.stringify(auditReport, null, 2) + "\n"
    );

    const vulnerabilityCounts = auditReport?.metadata?.vulnerabilities ?? {};
    const vulnerabilityTotal = Object.values(vulnerabilityCounts)
      .reduce((sum, value) => sum + (Number(value) || 0), 0);
    const auditStatus = auditReport?.metadata?.vulnerabilities
      ? (vulnerabilityTotal === 0 ? "clean" : "vulnerabilities_reported")
      : "unknown";

    const resolvedPackages = Object.entries(lock.packages ?? {})
      .filter(([name]) => name.startsWith("node_modules/"));
    const licenseInventory = resolvedPackages.map(([name, metadata]) => ({
      name: name.slice("node_modules/".length),
      version: metadata.version ?? null,
      license: typeof metadata.license === "string"
        ? metadata.license
        : (metadata.license?.type ?? null)
    }));
    const missingLicensePackages = licenseInventory
      .filter((item) => !item.license)
      .map((item) => item.name);
    writeFileSync(
      path.join(evidenceDirectory, "dependency-licenses.json"),
      JSON.stringify(licenseInventory, null, 2) + "\n"
    );

    const packageExports = packageMetadata.exports;
    const rootExport = packageExports?.["."] ?? packageExports;
    const entry = typeof rootExport === "string"
      ? rootExport
      : (rootExport?.import ?? rootExport?.default ?? packageMetadata.module ?? packageMetadata.main);
    if (!entry) {
      throw new Error("Unable to resolve the ESM entry point from html-minifier@5.5.2 package metadata");
    }
    const modulePath = path.resolve(temporaryDirectory, "node_modules", "html-minifier", entry);
    const minifierModule = await import(pathToFileURL(modulePath).href);
    const minify = minifierModule.minify ?? minifierModule.default?.minify ?? minifierModule.default;
    if (typeof minify !== "function") {
      throw new Error("html-minifier@5.5.2 did not expose a callable minify function");
    }

    const maxInputLength = 250000;
    const minifyOptions = {
      collapseWhitespace: true,
      conservativeCollapse: true,
      preserveLineBreaks: true,
      removeComments: false,
      removeAttributeQuotes: false,
      removeRedundantAttributes: false,
      removeEmptyAttributes: false,
      removeOptionalTags: false,
      collapseBooleanAttributes: false,
      removeScriptTypeAttributes: false,
      removeStyleLinkTypeAttributes: false,
      minifyCSS: false,
      minifyJS: false,
      minifySVG: false,
      minifyURLs: false,
      keepClosingSlash: true,
      caseSensitive: true,
      ignoreCustomFragments: [],
      maxInputLength
    };

    rmSync(minifierDirectory, { recursive: true, force: true });
    cpSync(path.join(variantsRoot, "never"), minifierDirectory, { recursive: true });
    const htmlFiles = htmlFilesUnder(minifierDirectory);
    for (const htmlFile of htmlFiles) {
      const source = readFileSync(htmlFile, "utf8");
      if (source.length > maxInputLength || Buffer.byteLength(source, "utf8") > maxInputLength) {
        throw new Error("HTML fixture exceeds bounded maxInputLength: " + path.relative(minifierDirectory, htmlFile));
      }
      const output = await minify(source, minifyOptions);
      if (typeof output !== "string") {
        throw new Error("Minifier returned a non-string result for " + path.relative(minifierDirectory, htmlFile));
      }
      writeFileSync(htmlFile, output);
    }

    const originalMeasurement = measureHtmlDirectory(path.join(variantsRoot, "never"));
    const minifiedMeasurement = measureHtmlDirectory(minifierDirectory);
    const originalVisits = simulateRouteVisits(originalMeasurement);
    const minifiedVisits = simulateRouteVisits(minifiedMeasurement);
    const delta = {
      coldTraversal: metricDelta(minifiedVisits.coldTraversal.total, originalVisits.coldTraversal.total),
      warmRepeatTraversal: metricDelta(minifiedVisits.warmRepeatTraversal.total, originalVisits.warmRepeatTraversal.total)
    };

    let minifierSnapshots = null;
    let semanticError = null;
    try {
      minifierSnapshots = await measureVariant("minifier");
    } catch (error) {
      semanticError = String(error.message ?? error);
    }

    const routeReports = {};
    for (const route of routes) {
      const original = neverSnapshots[route];
      const minified = minifierSnapshots?.[route];
      routeReports[route] = {
        semanticEquivalent: Boolean(original && minified && original.domSnapshot === minified.domSnapshot),
        serializationChanged: Boolean(original && minified && original.html !== minified.html),
        originalSha256: original?.sha256 ?? null,
        minifierSha256: minified?.sha256 ?? null,
        originalDomSha256: original?.domSha256 ?? null,
        minifierDomSha256: minified?.domSha256 ?? null
      };
    }
    const semanticEquivalent = !semanticError &&
      Object.values(routeReports).every((route) => route.semanticEquivalent);
    const licenseClear = packageMetadata.license === "MIT" && missingLicensePackages.length === 0;
    const auditClear = auditStatus === "clean";
    const materialSavingsThresholdPercent = 1;
    const savingsPercent = {
      gzip: originalVisits.coldTraversal.total.gzip > 0
        ? (-delta.coldTraversal.gzip / originalVisits.coldTraversal.total.gzip) * 100
        : 0,
      brotli: originalVisits.coldTraversal.total.brotli > 0
        ? (-delta.coldTraversal.brotli / originalVisits.coldTraversal.total.brotli) * 100
        : 0
    };
    const materialSavings = savingsPercent.gzip >= materialSavingsThresholdPercent ||
      savingsPercent.brotli >= materialSavingsThresholdPercent;
    const recommendation = !semanticEquivalent
      ? "reject_semantic_regression"
      : (!licenseClear || !auditClear)
        ? "do_not_adopt_pending_license_or_security_review"
        : materialSavings
          ? "candidate_for_manual_review"
          : "retain_astro_native";

    const report = {
      schemaVersion: 1,
      status: "completed",
      sourceSha: process.env.SOURCE_SHA ?? process.env.GITHUB_SHA ?? null,
      runId: process.env.GITHUB_RUN_ID ?? null,
      eventName: process.env.GITHUB_EVENT_NAME ?? null,
      nodeVersion: process.version,
      npmVersion: execFileSync("npm", ["--version"], {
        cwd: repositoryRoot,
        encoding: "utf8"
      }).trim(),
      package: {
        name: packageMetadata.name,
        version: packageMetadata.version,
        license: packageMetadata.license ?? null,
        engines: packageMetadata.engines ?? null,
        dependencies: packageMetadata.dependencies ?? {},
        peerDependencies: packageMetadata.peerDependencies ?? {},
        lifecycleScripts
      },
      dependencyGraph: {
        packageCount: resolvedPackages.length,
        optionalPackageCount: auditReport?.metadata?.dependencies?.optional ?? null,
        lockfileSha256: lockSha256,
        auditStatus,
        vulnerabilityCounts,
        licenseInventory,
        missingLicensePackages
      },
      options: minifyOptions,
      input: {
        fileCount: htmlFiles.length,
        maxInputLength
      },
      routes: routeReports,
      semanticEquivalent,
      semanticComparison: "Browser DOM tree with sorted attributes; text whitespace normalized outside pre/code/textarea/script/title/svg; viewport meta comma spacing normalized; stylesheet delivery excluded.",
      semanticError,
      materialSavingsThresholdPercent,
      savingsPercent,
      materialSavings,
      serializationChangedRoutes: Object.entries(routeReports)
        .filter(([, route]) => route.serializationChanged)
        .map(([route]) => route),
      original: {
        coldTraversal: originalVisits.coldTraversal.total,
        warmRepeatTraversal: originalVisits.warmRepeatTraversal.total
      },
      minified: {
        coldTraversal: minifiedVisits.coldTraversal.total,
        warmRepeatTraversal: minifiedVisits.warmRepeatTraversal.total
      },
      delta,
      recommendation,
      productionDependencyAdded: false,
      productionDefaultChanged: false,
      installMode: "temporary runner directory; npm install --ignore-scripts; no local or repository dependency installation"
    };

    writeFileSync(
      path.join(evidenceDirectory, "report.json"),
      JSON.stringify(report, null, 2) + "\n"
    );
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
        "## Isolated html-minifier 5.5.2 experiment",
        "",
        "- Status: **" + report.status + "**",
        "- License: " + (report.package.license ?? "unknown"),
        "- Resolved packages: " + report.dependencyGraph.packageCount,
        "- Missing license metadata: " + missingLicensePackages.length,
        "- Dependency lock SHA-256: " + report.dependencyGraph.lockfileSha256,
        "- npm audit: " + auditStatus + " (" + vulnerabilityTotal + " reported vulnerabilities)",
        "- Browser DOM semantic equivalence: **" + report.semanticEquivalent + "**",
        "- Cold traversal delta, gzip/Brotli: " + delta.coldTraversal.gzip + " B / " + delta.coldTraversal.brotli + " B",
        "- Cold savings: " + savingsPercent.gzip.toFixed(3) + "% gzip / " + savingsPercent.brotli.toFixed(3) + "% Brotli (material threshold: " + materialSavingsThresholdPercent + "%)",
        "- Warm traversal delta, gzip/Brotli: " + delta.warmRepeatTraversal.gzip + " B / " + delta.warmRepeatTraversal.brotli + " B",
        "- Recommendation: **" + report.recommendation + "**",
        "- Production dependency/default changed: **no**",
        ""
      ].join("\n"));
    }
    return report;
  } catch (error) {
    const report = {
      schemaVersion: 1,
      status: "blocked",
      sourceSha: process.env.SOURCE_SHA ?? process.env.GITHUB_SHA ?? null,
      error: String(error.message ?? error),
      productionDependencyAdded: false,
      productionDefaultChanged: false
    };
    writeFileSync(
      path.join(evidenceDirectory, "report.json"),
      JSON.stringify(report, null, 2) + "\n"
    );
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
        "## Isolated html-minifier 5.5.2 experiment",
        "",
        "- Status: **blocked**",
        "- Reason: " + report.error,
        "- Production dependency/default changed: **no**",
        ""
      ].join("\n"));
    }
    return report;
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

async function main() {
  const never = await measureVariant("never");
  const auto = await measureVariant("auto");
  const minifierExperiment = await runHtmlMinifierExperiment(never);
  const routeReports = {};
  for (const route of routes) {
    if (!never[route] || !auto[route]) throw new Error("Missing route snapshot: " + route);
    if (never[route].html !== auto[route].html) {
      throw new Error("Browser DOM semantics differ between never and auto for " + route +
        " (never=" + never[route].sha256 + ", auto=" + auto[route].sha256 + ")");
    }
    routeReports[route] = {
      semanticEquivalent: true,
      sha256: never[route].sha256
    };
  }

  const report = {
    schemaVersion: 1,
    sourceSha: process.env.SOURCE_SHA ?? process.env.GITHUB_SHA ?? null,
    browser: process.env.CHROME_BIN || "google-chrome",
    status: "passed",
    semanticEquivalent: true,
    cssDeliveryExcludedFromComparison: true,
    productionRoutes: ["/", "/articles/", "/articles/static-first-publishing/"],
    benchmarkFixtureRoutes: ["/articles/benchmark-long-form/", "/articles/benchmark-rtl-accessibility/"],
    routes: routeReports,
    minifierExperiment
  };
  writeFileSync(path.join(variantsRoot, "semantic-equivalence.json"), JSON.stringify(report, null, 2) + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      "## Browser semantic equivalence",
      "",
      "- Status: **passed**",
      "- Routes compared: " + routes.length,
      "- Compared canonical/OG metadata, Article JSON-LD, scripts, forms, boolean attributes, SVG/ARIA, RTL/Persian text and whitespace-sensitive content.",
      "- CSS delivery tags are excluded from the DOM comparison because auto and never intentionally differ there.",
      "- Production default remains never.",
      "- html-minifier experiment: " + minifierExperiment.status + " (" + (minifierExperiment.recommendation ?? "not run") + ").",
      ""
    ].join("\n"));
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}

main().catch(error => {
  process.stderr.write((error.stack ?? error) + "\n");
  process.exitCode = 1;
});
