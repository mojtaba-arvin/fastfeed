import { mkdir, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { normalizeTarget } from "./measure_crux.mjs";

export function buildPlan(targetUrl, outputDir) {
  const target = normalizeTarget("url", targetUrl);
  const origin = new URL(target).origin;
  const directory = path.resolve(outputDir);
  return [
    { scope: "url", target, formFactor: "PHONE", file: path.join(directory, "url-phone.json") },
    { scope: "url", target, formFactor: "DESKTOP", file: path.join(directory, "url-desktop.json") },
    { scope: "origin", target: origin, formFactor: "PHONE", file: path.join(directory, "origin-phone.json") },
    { scope: "origin", target: origin, formFactor: "DESKTOP", file: path.join(directory, "origin-desktop.json") }
  ];
}

export function summarizeReports(targetUrl, reports, generatedAt = new Date().toISOString()) {
  const normalizedUrl = normalizeTarget("url", targetUrl);
  const expected = new Set(["url:PHONE", "url:DESKTOP", "origin:PHONE", "origin:DESKTOP"]);
  const observed = reports.map(report => `${report.query?.scope}:${report.query?.formFactor}`);
  if (observed.length !== expected.size || observed.some(key => !expected.has(key)) || new Set(observed).size !== expected.size) {
    throw new Error("CrUX evidence manifest must contain exactly one URL/origin report for PHONE and DESKTOP");
  }
  const available = reports.filter(report => report.status === "available").length;
  return {
    schemaVersion: 1,
    source: "Chrome UX Report API",
    generatedAt,
    targetUrl: normalizedUrl,
    origin: new URL(normalizedUrl).origin,
    status: available === reports.length ? "available" : "incomplete",
    availableReports: available,
    totalReports: reports.length,
    reports: reports.map(report => ({
      scope: report.query.scope,
      target: report.query.target,
      formFactor: report.query.formFactor,
      status: report.status,
      collectionPeriod: report.collectionPeriod ?? null,
      reportedKey: report.reportedKey ?? null,
      reportedFormFactor: report.reportedFormFactor ?? null,
      file: report.file
    }))
  };
}

export async function collect({ targetUrl, outputDir, env = process.env, execute = spawnSync }) {
  if (!String(env.CRUX_API_KEY ?? "").trim()) throw new Error("Set CRUX_API_KEY in the environment; never pass it as a command-line argument");
  const plan = buildPlan(targetUrl, outputDir);
  await mkdir(path.resolve(outputDir), { recursive: true });
  const reports = [];

  for (const item of plan) {
    const args = [
      "scripts/measure_crux.mjs",
      item.scope === "url" ? "--url" : "--origin",
      item.target,
      "--form-factor",
      item.formFactor,
      "--output",
      item.file
    ];
    const result = execute(process.execPath, args, { cwd: process.cwd(), env, encoding: "utf8" });
    if (result.error) throw new Error(`CrUX ${item.scope}/${item.formFactor} collector could not start: ${result.error.message}`);
    if (result.status !== 0) {
      const detail = String(result.stderr ?? "").trim();
      throw new Error(`CrUX ${item.scope}/${item.formFactor} collector failed with exit ${result.status}${detail ? `: ${detail}` : ""}`);
    }
    const report = JSON.parse(await (await import("node:fs/promises")).readFile(item.file, "utf8"));
    reports.push({ ...report, file: path.basename(item.file) });
    console.log(`${item.scope.toUpperCase()} ${item.formFactor}: ${report.status}`);
  }

  const manifest = summarizeReports(targetUrl, reports);
  const manifestPath = path.join(path.resolve(outputDir), "manifest.json");
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
  console.log(`CrUX collection retained at ${manifestPath}: ${manifest.availableReports}/${manifest.totalReports} reports available; incomplete data is not a pass.`);
  return manifest;
}

function parseArgs(args) {
  const options = { targetUrl: process.env.TARGET_URL ?? null, outputDir: process.env.CRUX_EVIDENCE_DIR ?? null };
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    const value = args[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
    if (flag === "--url") options.targetUrl = value;
    else if (flag === "--output-dir") options.outputDir = value;
    else throw new Error(`Unknown option: ${flag}`);
    index += 1;
  }
  if (!options.targetUrl) throw new Error("Provide --url or set TARGET_URL");
  if (!options.outputDir) {
    const stamp = new Date().toISOString().replaceAll(":", "-");
    options.outputDir = path.join("evidence", "crux", stamp);
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  collect(parseArgs(process.argv.slice(2))).catch(error => {
    process.stderr.write((error?.message ?? String(error)) + "\n");
    process.exitCode = 1;
  });
}
