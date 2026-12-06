---
title: "Benchmark-only RTL and accessibility fixture"
description: "A draft-only route that exercises Persian RTL content, accessible form controls, SVG labels, and structured metadata."
pubDate: 2026-12-06
author: "FastFeed Benchmark"
tags:
  - benchmark
  - accessibility
  - rtl
draft: true
---

This fixture exercises the existing article template with a right-to-left Persian content region and semantic HTML controls. It is included only by the explicit HTML benchmark build.

<div class="benchmark-rtl" dir="rtl" lang="fa">
  <h2>آزمایش نمایش متن فارسی از راست به چپ</h2>
  <p>این متن نمونه برای بررسی حفظ جهت نوشتار، فاصله‌ها و محتوای فارسی در خروجی مرورگر استفاده می‌شود.</p>
  <p>ساختار صفحه باید بدون تغییر در عنوان‌ها، پیوندها و ترتیب خواندن باقی بماند.</p>
</div>

<form aria-label="Benchmark feedback form" action="/articles/" method="get">
  <label for="benchmark-email">Email address</label>
  <input id="benchmark-email" type="email" name="email" required aria-required="true" />
  <label for="benchmark-consent">
    <input id="benchmark-consent" type="checkbox" name="consent" checked disabled aria-label="Benchmark consent" />
    Benchmark consent
  </label>
  <label for="benchmark-notes">Notes</label>
  <textarea id="benchmark-notes" name="notes" rows="3" aria-label="Benchmark notes" readonly>first line
  second line</textarea>
  <button type="submit" disabled>Submit benchmark fixture</button>
</form>

<svg viewBox="0 0 24 24" role="img" aria-labelledby="benchmark-svg-title">
  <title id="benchmark-svg-title">Benchmark accessible mark</title>
  <path d="M12 2 L22 20 H2 Z"></path>
</svg>

<script type="application/json" id="benchmark-script-fixture">{"kind":"benchmark","preserve":"line one\nline two"}</script>
