import assert from "node:assert/strict";
import test from "node:test";
import { brotliCompressSync, gzipSync } from "node:zlib";
import postcss from "postcss";
import purgecss from "@fullhuman/postcss-purgecss";
import createScopedName from "mini-css-class-name/postcss-modules";

const purge = (css, html) =>
  postcss([
    purgecss({
      content: [{ raw: html, extension: "html" }],
      safelist: { standard: ["always-keep"], deep: [], greedy: [/data-astro-cid-/] }
    })
  ]).process(css, { from: undefined });

const purgeContent = (css, content) =>
  postcss([
    purgecss({
      content,
      safelist: { standard: ["always-keep"], deep: [], greedy: [/data-astro-cid-/] }
    })
  ]).process(css, { from: undefined });

test("removes unused selectors while preserving referenced classes", async () => {
  const result = await purge(".used{color:red}.unused{color:blue}", '<main class="used"></main>');
  assert.match(result.css, /\.used/);
  assert.doesNotMatch(result.css, /\.unused/);
});

test("preserves dynamic class alternatives visible in Astro expressions", async () => {
  const result = await purgeContent(
    ".is-active{display:block}.is-idle{display:none}.is-pinned{position:sticky}.never-used{color:red}",
    [{ raw: '<div class:list={["is-active", isPinned ? "is-pinned" : "is-idle"]}></div>', extension: "astro" }]
  );
  for (const selector of [".is-active", ".is-idle", ".is-pinned"]) assert.ok(result.css.includes(selector));
  assert.doesNotMatch(result.css, /\.never-used/);
});

test("preserves classes assembled from source constants", async () => {
  const result = await purgeContent(
    ".button-primary{color:white}.button-danger{color:red}.not-referenced{color:gray}",
    [{ raw: 'const primaryButtonClass = "button-primary";\n<button class={primaryButtonClass}>Publish</button>', extension: "astro" }]
  );
  assert.match(result.css, /\.button-primary/);
  assert.doesNotMatch(result.css, /\.button-danger/);
  assert.doesNotMatch(result.css, /\.not-referenced/);
});

test("scans Markdown and MDX content for editorial selectors", async () => {
  const result = await purgeContent(
    ".article-callout{border:1px solid}.article-note{font-style:italic}.unused-card{display:none}",
    [{ raw: '# Article\n\n<div class="article-callout">Important</div>\n\n<div class="article-note">Note</div>', extension: "mdx" }]
  );
  assert.match(result.css, /\.article-callout/);
  assert.match(result.css, /\.article-note/);
  assert.doesNotMatch(result.css, /\.unused-card/);
});

test("preserves build-time CMS class names from JSON exports", async () => {
  const result = await purgeContent(
    ".cms-promo{display:grid}.cms-featured{font-weight:bold}.cms-stale{display:none}",
    [{ raw: '{"className":"cms-promo","classes":["cms-featured"]}', extension: "json" }]
  );
  assert.match(result.css, /\.cms-promo/);
  assert.match(result.css, /\.cms-featured/);
  assert.doesNotMatch(result.css, /\.cms-stale/);
});

test("keeps CSS custom properties and keyframes used by retained selectors", async () => {
  const result = await purgeContent(
    ".hero{color:var(--brand-color);animation:fade-in 1s}@keyframes fade-in{from{opacity:0}to{opacity:1}}.unused{color:red}",
    [{ raw: '<section class="hero"></section>', extension: "html" }]
  );
  assert.match(result.css, /\.hero/);
  assert.match(result.css, /var\(--brand-color\)/);
  assert.match(result.css, /@keyframes fade-in/);
  assert.doesNotMatch(result.css, /\.unused/);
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


test("preserves pseudo-classes and pseudo-elements for referenced selectors", async () => {
  const result = await purgeContent(
    ".card:hover{color:red}.card:focus-visible{outline:2px solid}.card::before{content:\"*\"}.stale:hover{color:gray}",
    [{ raw: '<a class="card">Read article</a>', extension: "html" }]
  );
  assert.match(result.css, /\.card:hover/);
  assert.match(result.css, /\.card:focus-visible/);
  assert.match(result.css, /\.card::before/);
  assert.doesNotMatch(result.css, /\.stale:hover/);
});

test("reduces raw, gzip, and Brotli bytes for a synthetic unused-selector fixture", async () => {
  const unused = Array.from(
    { length: 48 },
    (_, index) => `.unused-${index}{color:#123456;background:#abcdef;padding:${index + 1}px;margin:${index + 2}px}`
  ).join("");
  const css = `.article-card{display:block;color:#17202a}.article-card:hover{color:#000}.article-card:focus-visible{outline:2px solid}${unused}`;
  const result = await purgeContent(
    css,
    [{ raw: '<article class="article-card">FastFeed</article>', extension: "html" }]
  );
  const source = Buffer.from(css);
  const optimized = Buffer.from(result.css);
  assert.ok(optimized.length < source.length);
  assert.ok(gzipSync(optimized).length < gzipSync(source).length);
  assert.ok(brotliCompressSync(optimized).length < brotliCompressSync(source).length);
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
