import assert from "node:assert/strict";
import test from "node:test";
import postcss from "postcss";
import purgecss from "@fullhuman/postcss-purgecss";
import createScopedName from "mini-css-class-name/postcss-modules";

const purge = (css, html) =>
  postcss([
    purgecss({
      content: [{ raw: html, extension: "html" }],
      safelist: {
        standard: ["always-keep"],
        deep: [],
        greedy: [/data-astro-cid-/]
      }
    })
  ]).process(css, { from: undefined });

test("removes unused selectors while preserving referenced classes", async () => {
  const result = await purge(
    ".used{color:red}.unused{color:blue}",
    '<main class="used"></main>'
  );
  assert.match(result.css, /\.used/);
  assert.doesNotMatch(result.css, /\.unused/);
});

test("preserves dynamic class alternatives visible in source", async () => {
  const result = await purge(
    ".is-active{display:block}.is-idle{display:none}.never-used{color:red}",
    '<div class={active ? "is-active" : "is-idle"}></div>'
  );
  assert.match(result.css, /\.is-active/);
  assert.match(result.css, /\.is-idle/);
  assert.doesNotMatch(result.css, /\.never-used/);
});

test("preserves safelisted selectors and Astro scoped selectors", async () => {
  const result = await purge(
    ".always-keep{color:red}h1[data-astro-cid-abc123]{color:blue}.unused{color:green}",
    '<h1 data-astro-cid-abc123>FastFeed</h1>'
  );
  assert.match(result.css, /\.always-keep/);
  assert.match(result.css, /data-astro-cid-abc123/);
  assert.doesNotMatch(result.css, /\.unused/);
});

test("generates stable, valid, collision-free short CSS Module names", () => {
  const generate = createScopedName();
  const wordmark = generate("wordmark", "src/styles/brand.module.css");
  const eyebrow = generate("eyebrow", "src/styles/brand.module.css");
  const sameWordmark = generate("wordmark", "src/styles/brand.module.css");
  const otherModule = generate("wordmark", "src/styles/other.module.css");

  assert.equal(wordmark, sameWordmark);
  assert.notEqual(wordmark, eyebrow);
  assert.notEqual(wordmark, otherModule);
  assert.match(wordmark, /^[a-zA-Z_][a-zA-Z0-9_-]*$/);
  assert.match(eyebrow, /^[a-zA-Z_][a-zA-Z0-9_-]*$/);
  assert.ok(wordmark.length <= 2);
  assert.ok(eyebrow.length <= 2);
});
