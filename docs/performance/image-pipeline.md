# Responsive editorial image pipeline

## Selected implementation

Use Astro 7.4.14 `astro:assets` with the native `Picture` component. Sharp 0.35.6 is already resolved through Astro's image service in the locked dependency graph. Do not add a direct Sharp dependency or a second image optimizer unless exact Linux deployment evidence demonstrates a need.

The source image belongs under `src/` when it needs build-time transformation. Files under `public/` are copied as-is and do not enter Astro's image optimization pipeline. Article frontmatter may provide `coverImage` and must provide a non-empty `coverImageAlt` whenever an image is present.

## Rendering contract

- `Picture` emits AVIF and WebP source sets with the browser-selected fallback.
- Article cover widths are 480, 768, and 960 pixels; listing widths are 320, 480, and 768 pixels. The `sizes` attribute reflects the content column.
- Astro emits intrinsic dimensions; CSS reserves a 3:2 media box to avoid image-induced layout shift.
- The article hero is eager with high fetch priority; listing thumbnails are lazy-loaded.
- Meaningful alt text is required for every informative cover.
- Sharp and transformation code remain build-time only; no image service code is shipped to the browser.

## Automated acceptance

After the production build, `scripts/check_image_outputs.py` fails closed unless the representative article and listing routes contain AVIF and WebP sources, intrinsic dimensions, alt text, correct hero priority, and lazy-loaded listing imagery. The existing production-output budget also accounts for generated image bytes. The Performance budgets workflow runs this check on Ubuntu after building the production site.

## Fixture and visual-quality limitations

The checked-in cover is a deterministic vector fixture for validating the complete Astro transformation path and browser markup. It is not a substitute for photographic JPEG/PNG fixtures or a human visual-quality review. Before claiming photographic quality acceptance, add representative licensed raster sources (landscape, portrait, transparent PNG and high-resolution photo), compare AVIF/WebP at target widths, and retain visual review plus Linux build/memory evidence. Synthetic vector conversion results must not be presented as photographic quality measurements.
