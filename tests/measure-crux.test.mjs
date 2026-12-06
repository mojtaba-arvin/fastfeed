import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fetchCruxRecord,
  normalizeCruxResponse,
  normalizeTarget,
  parseOptions
} from "../scripts/measure_crux.mjs";

const url = "https://fastfeed.example/articles/field-data/";
const origin = "https://fastfeed.example";
const apiKey = "unit-test-key-not-a-secret";
const generatedAt = "2026-12-06T00:00:00.000Z";
const period = {
  firstDate: { year: 2026, month: 11, day: 9 },
  lastDate: { year: 2026, month: 12, day: 6 }
};
const fullRecord = {
  record: {
    key: { url, formFactor: "PHONE" },
    collectionPeriod: period,
    metrics: {
      largest_contentful_paint: { percentiles: { p75: "2400" } },
      interaction_to_next_paint: { percentiles: { p75: "180" } },
      cumulative_layout_shift: { percentiles: { p75: "0.04" } },
      experimental_time_to_first_byte: { percentiles: { p75: "620" } }
    }
  }
};
function response(status, payload = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => payload
  };
}

test("URL-level query records PHONE p75 values and never exposes the API key", async () => {
  let requestUrl;
  let requestBody;
  const report = await fetchCruxRecord({
    apiKey,
    scope: "url",
    target: url,
    formFactor: "PHONE",
    generatedAt,
    fetchImpl: async (request, init) => {
      requestUrl = request;
      requestBody = JSON.parse(init.body);
      assert.equal(init.method, "POST");
      assert.equal(init.headers["content-type"], "application/json");
      return response(200, fullRecord);
    }
  });
  assert.equal(new URL(requestUrl).searchParams.get("key"), apiKey);
  assert.deepEqual(requestBody, {
    url,
    formFactor: "PHONE",
    metrics: ["largest_contentful_paint", "interaction_to_next_paint", "cumulative_layout_shift", "experimental_time_to_first_byte"]
  });
  assert.equal(report.status, "available");
  assert.equal(report.generatedAt, generatedAt);
  assert.deepEqual(report.collectionPeriod, period);
  assert.equal(report.reportedKey, url);
  assert.deepEqual(report.metrics, {
    lcp: { p75: 2400, unit: "ms" },
    inp: { p75: 180, unit: "ms" },
    cls: { p75: 0.04, unit: "unitless" },
    ttfb: { p75: 620, unit: "ms" }
  });
  assert.equal(JSON.stringify(report).includes(apiKey), false);
});

test("origin-level DESKTOP query remains explicitly origin-scoped", async () => {
  let requestBody;
  const report = await fetchCruxRecord({
    apiKey,
    scope: "origin",
    target: origin,
    formFactor: "DESKTOP",
    generatedAt,
    fetchImpl: async (_request, init) => {
      requestBody = JSON.parse(init.body);
      return response(200, {
        record: {
          key: { origin, formFactor: "DESKTOP" },
          collectionPeriod: period,
          metrics: { largest_contentful_paint: { percentiles: { p75: 2100 } } }
        }
      });
    }
  });
  assert.deepEqual(requestBody, {
    origin,
    formFactor: "DESKTOP",
    metrics: ["largest_contentful_paint", "interaction_to_next_paint", "cumulative_layout_shift", "experimental_time_to_first_byte"]
  });
  assert.equal(report.query.scope, "origin");
  assert.equal(report.reportedScope, "origin");
  assert.equal(report.reportedKey, origin);
  assert.equal(report.status, "partial");
  assert.equal(report.metrics.lcp.p75, 2100);
  assert.equal(report.metrics.inp.p75, null);
  assert.equal(report.metrics.cls.p75, null);
    assert.equal(report.metrics.ttfb.p75, null);
});

test("404 and empty records are reported as insufficient data, not a pass", async () => {
  const query = { scope: "url", target: url, formFactor: "PHONE" };
  const missing = await fetchCruxRecord({
    apiKey, ...query, generatedAt,
    fetchImpl: async () => response(404)
  });
  const empty = normalizeCruxResponse({}, query, generatedAt);
  for (const report of [missing, empty]) {
    assert.equal(report.status, "insufficient_data");
    assert.equal(report.metrics.lcp.p75, null);
    assert.equal(report.metrics.inp.p75, null);
    assert.equal(report.metrics.cls.p75, null);
    assert.equal(report.metrics.ttfb.p75, null);
    assert.ok(report.reason);
  }
});

test("invalid targets and unsupported form factors fail before network access", async () => {
  assert.throws(() => normalizeTarget("url", "http://fastfeed.example/"), /HTTPS/);
  assert.throws(() => normalizeTarget("url", "https://user:pass@fastfeed.example/"), /credentials/);
  assert.throws(() => normalizeTarget("url", "https://fastfeed.example/?token=secret"), /query parameters/);
  assert.throws(() => normalizeTarget("origin", "https://fastfeed.example/articles/"), /without a path/);
  await assert.rejects(
    fetchCruxRecord({
      apiKey, scope: "url", target: url, formFactor: "TABLET",
      fetchImpl: async () => { throw new Error("network must not be called"); }
    }),
    /PHONE or DESKTOP/
  );
});

test("CLI options require one scope, a form factor, and an environment API key", () => {
  assert.throws(() => parseOptions(["--form-factor", "PHONE"], { CRUX_API_KEY: apiKey }), /exactly one/);
  assert.throws(() => parseOptions(["--url", url, "--origin", origin, "--form-factor", "PHONE"], { CRUX_API_KEY: apiKey }), /exactly one/);
  assert.throws(() => parseOptions(["--url", url], { CRUX_API_KEY: apiKey }), /PHONE or DESKTOP/);
  assert.throws(() => parseOptions(["--url", url, "--form-factor", "PHONE"], {}), /CRUX_API_KEY/);
  const options = parseOptions(["--url", url, "--form-factor", "phone"], { CRUX_API_KEY: apiKey });
  assert.equal(options.scope, "url");
  assert.equal(options.formFactor, "PHONE");
  assert.equal(options.apiKey, apiKey);
});

test("non-404 API failures stop without leaking request credentials", async () => {
  await assert.rejects(
    fetchCruxRecord({
      apiKey, scope: "url", target: url, formFactor: "PHONE",
      fetchImpl: async () => response(403)
    }),
    error => {
      assert.equal(error.message, "CrUX API request failed with HTTP 403");
      assert.equal(error.message.includes(apiKey), false);
      return true;
    }
  );
});

test("mismatched response scope or form factor is rejected without reporting metrics", () => {
  const report = normalizeCruxResponse({
    record: {
      key: { origin, formFactor: "DESKTOP" },
      collectionPeriod: period,
      metrics: fullRecord.record.metrics
    }
  }, { scope: "url", target: url, formFactor: "PHONE" }, generatedAt);
  assert.equal(report.status, "scope_mismatch");
  assert.equal(report.reportedKey, origin);
  assert.equal(report.reportedFormFactor, "DESKTOP");
  assert.equal(report.metrics.lcp.p75, null);
  assert.equal(report.metrics.inp.p75, null);
  assert.equal(report.metrics.cls.p75, null);
  assert.equal(report.metrics.ttfb.p75, null);
});

test("CrUX URL normalization is preserved and does not lose URL-level provenance", () => {
  const normalizedUrl = "https://fastfeed.example/articles/field-data";
  const normalization = { originalUrl: url, normalizedUrl };
  const report = normalizeCruxResponse({
    record: {
      key: { url: normalizedUrl, formFactor: "PHONE" },
      collectionPeriod: period,
      metrics: fullRecord.record.metrics
    },
    urlNormalizationDetails: normalization
  }, { scope: "url", target: url, formFactor: "PHONE" }, generatedAt);
  assert.equal(report.status, "available");
  assert.equal(report.reportedKey, normalizedUrl);
  assert.deepEqual(report.urlNormalizationDetails, normalization);
});
