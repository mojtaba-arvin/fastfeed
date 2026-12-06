import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { fileURLToPath } from "node:url";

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
      const semanticHtml = stripCssDelivery(html);
      snapshots[route] = {
        sha256: createHash("sha256").update(semanticHtml).digest("hex"),
        html: semanticHtml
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

async function main() {
  const never = await measureVariant("never");
  const auto = await measureVariant("auto");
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
    routes: routeReports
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
      ""
    ].join("\n"));
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}

main().catch(error => {
  process.stderr.write((error.stack ?? error) + "\n");
  process.exitCode = 1;
});
