import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPlan, summarizeReports } from "../scripts/collect_crux_evidence.mjs";

const url = "https://fastfeed.example/articles/field-data/";

test("local collection plan covers URL and origin for PHONE and DESKTOP", () => {
  const plan = buildPlan(url, ".tmp/crux");
  assert.equal(plan.length, 4);
  assert.deepEqual(plan.map(item => [item.scope, item.formFactor]), [
    ["url", "PHONE"], ["url", "DESKTOP"], ["origin", "PHONE"], ["origin", "DESKTOP"]
  ]);
  assert.equal(plan[2].target, "https://fastfeed.example");
  assert.equal(plan[3].target, "https://fastfeed.example");
  assert.ok(plan.every(item => item.file.startsWith(process.cwd())));
});

test("manifest never promotes partial or insufficient data to an available result", () => {
  const statuses = ["available", "partial", "insufficient_data", "scope_mismatch"];
  const reports = statuses.map((status, index) => ({
    query: {
      scope: index < 2 ? "url" : "origin",
      target: index < 2 ? url : "https://fastfeed.example",
      formFactor: index % 2 === 0 ? "PHONE" : "DESKTOP"
    },
    status,
    collectionPeriod: null,
    reportedKey: null,
    reportedFormFactor: null,
    file: `report-${index}.json`
  }));
  const manifest = summarizeReports(url, reports, "2026-12-08T00:00:00.000Z");
  assert.equal(manifest.status, "incomplete");
  assert.equal(manifest.availableReports, 1);
  assert.equal(manifest.totalReports, 4);
  assert.equal(JSON.stringify(manifest).includes("CRUX_API_KEY"), false);
});

test("manifest rejects duplicate or missing scope/form-factor reports", () => {
  const report = (scope, formFactor) => ({
    query: { scope, target: scope === "url" ? url : "https://fastfeed.example", formFactor },
    status: "available"
  });
  assert.throws(() => summarizeReports(url, [report("url", "PHONE")]), /exactly one/);
  assert.throws(() => summarizeReports(url, [
    report("url", "PHONE"), report("url", "PHONE"),
    report("origin", "PHONE"), report("origin", "DESKTOP")
  ]), /exactly one/);
});
