import assert from "node:assert/strict";
import test from "node:test";
import { shouldIncludeArticle } from "../src/lib/article-visibility.mjs";

test("public builds exclude draft articles", () => {
  assert.equal(shouldIncludeArticle({ draft: true }, {}), false);
});

test("benchmark builds include draft fixture routes only with explicit opt-in", () => {
  assert.equal(shouldIncludeArticle({ draft: true }, { FASTFEED_BENCHMARK_INCLUDE_DRAFTS: "1" }), true);
  assert.equal(shouldIncludeArticle({ draft: true }, { FASTFEED_BENCHMARK_INCLUDE_DRAFTS: "0" }), false);
});

test("published articles remain included in every build mode", () => {
  assert.equal(shouldIncludeArticle({ draft: false }, {}), true);
  assert.equal(shouldIncludeArticle({ draft: false }, { FASTFEED_BENCHMARK_INCLUDE_DRAFTS: "1" }), true);
});
