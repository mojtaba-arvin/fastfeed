#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const API_ENDPOINT = "https://chromeuxreport.googleapis.com/v1/records:queryRecord";
const FORM_FACTORS = new Set(["PHONE", "DESKTOP"]);
const METRICS = [
  ["lcp", "largest_contentful_paint", "ms"],
  ["inp", "interaction_to_next_paint", "ms"],
  ["cls", "cumulative_layout_shift", "unitless"],
  ["ttfb", "experimental_time_to_first_byte", "ms"]
];

export const USAGE = [
  "Usage:",
  "  CRUX_API_KEY=... node scripts/measure_crux.mjs --url https://example.com/path/ --form-factor PHONE",
  "  CRUX_API_KEY=... node scripts/measure_crux.mjs --origin https://example.com --form-factor DESKTOP",
  "",
  "Choose exactly one of --url or --origin. Run PHONE and DESKTOP separately.",
  "CRUX_API_KEY is read only from the environment and is never written to the report.",
  "Use --output <new-file> to write a JSON report without overwriting an existing file."
].join("\n") + "\n";

export function normalizeTarget(scope, target) {
  if (scope !== "url" && scope !== "origin") {
    throw new Error("Scope must be url or origin");
  }
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    throw new Error("Target must be a valid absolute HTTPS URL");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("CrUX targets must use HTTPS");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("CrUX targets must not contain credentials, query parameters, or fragments");
  }
  if (scope === "origin" && parsed.pathname !== "/") {
    throw new Error("Origin queries must contain only the origin, without a path");
  }
  return scope === "origin" ? parsed.origin : parsed.href;
}

function normalizeFormFactor(value) {
  const formFactor = String(value ?? "").toUpperCase();
  if (!FORM_FACTORS.has(formFactor)) {
    throw new Error("Form factor must be PHONE or DESKTOP");
  }
  return formFactor;
}

export function parseOptions(args, env = process.env) {
  const values = {
    url: null,
    origin: null,
    formFactor: env.CRUX_FORM_FACTOR ?? null,
    output: env.CRUX_OUTPUT ?? null
  };
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === "--help" || flag === "-h") return { help: true };
    if (!["--url", "--origin", "--form-factor", "--output"].includes(flag)) {
      throw new Error("Unknown option: " + flag);
    }
    const value = args[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error("Missing value for " + flag);
    }
    index += 1;
    if (flag === "--url") values.url = value;
    if (flag === "--origin") values.origin = value;
    if (flag === "--form-factor") values.formFactor = value;
    if (flag === "--output") values.output = value;
  }

  if (Boolean(values.url) === Boolean(values.origin)) {
    throw new Error("Provide exactly one of --url or --origin");
  }
  const scope = values.url ? "url" : "origin";
  const target = normalizeTarget(scope, values[scope]);
  const formFactor = normalizeFormFactor(values.formFactor);
  const apiKey = String(env.CRUX_API_KEY ?? "").trim();
  if (!apiKey) throw new Error("Set CRUX_API_KEY in the environment; never pass it as a command-line argument");
  return { scope, target, formFactor, apiKey, output: values.output };
}

function emptyMetrics() {
  return Object.fromEntries(METRICS.map(([name, , unit]) => [name, { p75: null, unit }]));
}

export function normalizeCruxResponse(payload, query, generatedAt = new Date().toISOString()) {
  const record = payload?.record;
  if (!record) {
    return {
      schemaVersion: 1,
      source: "Chrome UX Report API",
      generatedAt,
      query: { scope: query.scope, target: query.target, formFactor: query.formFactor },
      status: "insufficient_data",
      reason: "No CrUX record is available for this exact scope and form factor.",
      collectionPeriod: null,
      reportedScope: null,
      reportedKey: null,
      reportedFormFactor: null,
      urlNormalizationDetails: null,
      metrics: emptyMetrics()
    };
  }

  const reportedScope = record.key?.url ? "url" : record.key?.origin ? "origin" : null;
  const reportedKey = record.key?.url ?? record.key?.origin ?? null;
  const reportedFormFactor = record.key?.formFactor ?? null;
  const urlNormalizationDetails = payload?.urlNormalizationDetails ?? null;
  const urlMatches = reportedScope === query.scope && (
    reportedKey === query.target ||
    (query.scope === "url" &&
      urlNormalizationDetails?.originalUrl === query.target &&
      urlNormalizationDetails?.normalizedUrl === reportedKey)
  );
  const collectionPeriod = record.collectionPeriod?.firstDate && record.collectionPeriod?.lastDate
    ? { firstDate: record.collectionPeriod.firstDate, lastDate: record.collectionPeriod.lastDate }
    : null;

  if (!urlMatches || reportedFormFactor !== query.formFactor) {
    return {
      schemaVersion: 1,
      source: "Chrome UX Report API",
      generatedAt,
      query: { scope: query.scope, target: query.target, formFactor: query.formFactor },
      status: "scope_mismatch",
      reason: "CrUX returned a record key that does not match the requested URL/origin and form factor.",
      collectionPeriod,
      reportedScope,
      reportedKey,
      reportedFormFactor,
      urlNormalizationDetails,
      metrics: emptyMetrics()
    };
  }

  const metrics = Object.fromEntries(METRICS.map(([name, apiName, unit]) => {
    const raw = record.metrics?.[apiName]?.percentiles?.p75;
    const value = raw === null || raw === undefined || raw === "" ? null : Number(raw);
    return [name, { p75: Number.isFinite(value) ? value : null, unit }];
  }));
  const availableCount = Object.values(metrics).filter(metric => metric.p75 !== null).length;
  const status = availableCount === METRICS.length
    ? "available"
    : availableCount > 0
      ? "partial"
      : "insufficient_data";

  return {
    schemaVersion: 1,
    source: "Chrome UX Report API",
    generatedAt,
    query: { scope: query.scope, target: query.target, formFactor: query.formFactor },
    status,
    ...(status === "partial" ? { reason: "CrUX returned only a subset of the requested metrics." } : {}),
    ...(status === "insufficient_data" ? { reason: "The CrUX record contains none of the requested metric percentiles." } : {}),
    collectionPeriod,
    reportedScope,
    reportedKey,
    reportedFormFactor,
    urlNormalizationDetails,
    metrics
  };
}

export async function fetchCruxRecord({
  apiKey,
  scope,
  target,
  formFactor,
  fetchImpl = fetch,
  generatedAt
}) {
  if (!String(apiKey ?? "").trim()) throw new Error("A CrUX API key is required");
  const normalizedTarget = normalizeTarget(scope, target);
  const normalizedFormFactor = normalizeFormFactor(formFactor);
  const query = { scope, target: normalizedTarget, formFactor: normalizedFormFactor };
  const requestBody = {
    [scope]: normalizedTarget,
    formFactor: normalizedFormFactor,
    metrics: METRICS.map(([, apiName]) => apiName)
  };
  const response = await fetchImpl(API_ENDPOINT + "?key=" + encodeURIComponent(apiKey), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(15000)
  });
  if (response.status === 404) {
    return normalizeCruxResponse(null, query, generatedAt);
  }
  if (!response.ok) {
    throw new Error("CrUX API request failed with HTTP " + response.status);
  }
  return normalizeCruxResponse(await response.json(), query, generatedAt);
}

export async function runCli(args = process.argv.slice(2), env = process.env, fetchImpl = fetch) {
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(USAGE);
    return null;
  }
  const options = parseOptions(args, env);
  const report = await fetchCruxRecord({ ...options, fetchImpl });
  const serialized = JSON.stringify(report, null, 2) + "\n";
  if (options.output) {
    await writeFile(options.output, serialized, { encoding: "utf8", flag: "wx" });
  } else {
    process.stdout.write(serialized);
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch(error => {
    process.stderr.write((error?.message ?? String(error)) + "\n");
    process.exitCode = 1;
  });
}
