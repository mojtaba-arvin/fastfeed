---
title: "Benchmark-only long-form rendering fixture"
description: "A draft-only route used to compare Astro stylesheet delivery across a representative long-form article."
pubDate: 2026-12-05
author: "FastFeed Benchmark"
tags:
  - benchmark
  - long-form
draft: true
---

# A long-form article route

This draft-only article exercises the existing article template with headings, paragraphs, lists, links, and a table. It is included only by the explicit HTML benchmark build and never appears in the normal production route set.

## Structured sections

A publishing page should preserve its reading order when CSS is linked externally or inlined. The route includes enough text to exercise line wrapping, metadata layout, and long-form reading without introducing a new production content commitment.

- First item with a short explanation.
- Second item with a longer explanation that wraps across a typical article column.
- Third item with an ordinary [internal link](/articles/) to the published article index.

| Field | Benchmark value |
| --- | --- |
| Route type | Article detail |
| Content shape | Long form |
| Visibility | Draft-only |

## Whitespace-sensitive code

The code block below must preserve indentation and repeated spaces in the browser DOM:

```js
function benchmarkWhitespace() {
  return "  preserve spaces  ";
}
```

## Closing notes

The benchmark route is a fixture, not a published article. The production build must continue to exclude it unless the explicit benchmark environment flag is set.
