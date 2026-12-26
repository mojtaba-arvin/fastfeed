# Responsive editorial image pipeline

## Implementation contract

FastFeed uses Astro 7.5.2 `astro:assets` and the native `Picture` component. Sharp 0.35.6 is resolved through Astro's optional image-service dependency; the deterministic fixture generator and quality/size verifier invoke that native transformation engine. Sharp is not a direct project dependency, imported by browser code, or shipped as a runtime dependency.

Source images belong under `src/` for build-time transformation. Files under `public/` are copied as-is. Article frontmatter may provide `coverImage` and must provide non-empty `coverImageAlt` whenever an image is present.

## Rendering contract

- `Picture` emits AVIF and WebP source sets with the browser-selected source fallback.
- Article covers use responsive widths and a content-column `sizes` value.
- Astro emits intrinsic dimensions; CSS reserves the media aspect ratio to avoid image-induced layout shift.
- The article hero is eager with high fetch priority; listing thumbnails are lazy-loaded.
- Meaningful alt text is required for every informative cover.
- Sharp and transformation code remain build-time only; no image service code is shipped to the browser.

## Reproducible raster fixture matrix

The build generates deterministic, local raster fixtures directly from raw RGBA pixel buffers (no SVG intermediate, remote downloads, or user data) before Astro runs:

| Fixture | Source format | Dimensions | Purpose |
| --- | --- | ---: | --- |
| Editorial landscape | JPEG | 1600×900 | Article hero / LCP path |
| Editorial thumbnail | JPEG | 640×360 | Listing-card and small responsive widths |
| Editorial portrait | JPEG | 720×1080 | Portrait crop and responsive widths |
| Transparent illustration | PNG | 640×420 | Alpha-channel preservation |
| High-resolution editorial | JPEG | 4000×3000 | Large-source downscaling and memory pressure |

These are synthetic test images, not editorial photographs. They exercise actual JPEG/PNG decoders and AVIF/WebP encoders with reproducible inputs. They must not be described as photographic-quality acceptance.

## Automated output and quality checks

Run `npm run build` then `npm run verify:image-fixtures`. The verifier transforms every fixture to AVIF and WebP at multiple target widths, checks dimensions and alpha preservation, records source/output byte counts, and computes PSNR against the resized source. It fails on malformed output, wrong dimensions, lost transparency, PSNR below 28 dB, or a photo-like JPEG derivative that is not smaller than its source.

`scripts/check_image_outputs.py` separately inspects the actual built article and listing HTML for AVIF/WebP sources, intrinsic dimensions, meaningful alt text, eager/high-priority hero behavior, and lazy-loaded listing imagery. The CI build retains the machine-readable fixture report, selected WebP previews for visual inspection, and Linux build resource measurements.

Gzip/Brotli measurements are useful for HTML/CSS/JSON but are not a meaningful optimization target for already-compressed AVIF/WebP/WOFF2 files.

## Optional editorial-photo acceptance

The synthetic fixtures establish deterministic format, transform, size, alpha, and quality-regression coverage. They do not replace:
- representative licensed editorial photographs and a human visual review at desktop/mobile sizes;
- browser-level AVIF/WebP fallback review on the supported browser matrix;
- a measured production content mix.

Issue #26 is closed as completed for the repository-owned responsive image pipeline, synthetic raster fixtures, output verification, and Linux Docker evidence. The checks above are optional content/production acceptance when licensed editorial photographs and a representative content mix are available; they are not an outstanding software-completion gate. Do not claim photo quality from vector or synthetic fixtures.
