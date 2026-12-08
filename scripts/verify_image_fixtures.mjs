import { copyFile, mkdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { performance } from "node:perf_hooks";

const root = path.resolve("src/content/articles/images/generated");
const reportPath = path.resolve(process.argv[2] ?? ".image-evidence/image-pipeline.json");
const fixtures = [
  { name: "landscape.jpg", widths: [320, 480, 768, 960], photo: true, alpha: false },
  { name: "thumbnail.jpg", widths: [160, 240, 320], photo: true, alpha: false },
  { name: "portrait.jpg", widths: [320, 480], photo: true, alpha: false },
  { name: "transparent.png", widths: [320, 480], photo: false, alpha: true },
  { name: "high-resolution.jpg", widths: [480, 960, 1600], photo: true, alpha: false }
];
const temporary = await import("node:fs/promises").then(({ mkdtemp }) => mkdtemp(path.join(os.tmpdir(), "fastfeed-image-fixtures-")));
const previewDir = path.resolve(".image-evidence/previews");
const started = performance.now();

function psnr(left, right) {
  if (left.data.length !== right.data.length) throw new Error("Cannot compare differently sized image buffers");
  let squaredError = 0;
  for (let index = 0; index < left.data.length; index += 1) {
    const delta = left.data[index] - right.data[index];
    squaredError += delta * delta;
  }
  const mse = squaredError / left.data.length;
  return mse === 0 ? 99 : 10 * Math.log10((255 * 255) / mse);
}

async function pixels(file, width) {
  return sharp(file).resize({ width, withoutEnlargement: true }).flatten({ background: "#ffffff" })
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
}

try {
  const report = {
    schemaVersion: 1,
    engine: { sharp: sharp.versions.sharp, libvips: sharp.versions.vips, node: process.version },
    qualityThresholdPsnrDb: 28,
    fixtures: []
  };
  await mkdir(path.dirname(reportPath), { recursive: true });
  await mkdir(previewDir, { recursive: true });

  for (const fixture of fixtures) {
    const sourcePath = path.join(root, fixture.name);
    const sourceStats = await stat(sourcePath);
    const sourceMetadata = await sharp(sourcePath).metadata();
    if (!sourceMetadata.width || !sourceMetadata.height) throw new Error(`Missing source dimensions: ${fixture.name}`);
    if (fixture.alpha && !sourceMetadata.hasAlpha) throw new Error(`PNG fixture lost its alpha channel: ${fixture.name}`);
    const fixtureReport = {
      name: fixture.name,
      source: { format: sourceMetadata.format, width: sourceMetadata.width, height: sourceMetadata.height, bytes: sourceStats.size, hasAlpha: Boolean(sourceMetadata.hasAlpha) },
      variants: []
    };

    for (const width of fixture.widths) {
      for (const format of ["avif", "webp"]) {
        const destination = path.join(temporary, `${path.parse(fixture.name).name}-${width}.${format}`);
        const pipeline = sharp(sourcePath).resize({ width, withoutEnlargement: true });
        if (format === "avif") await pipeline.avif({ quality: 52, effort: 4 }).toFile(destination);
        else await pipeline.webp({ quality: 78, effort: 4, smartSubsample: true }).toFile(destination);

        const metadata = await sharp(destination).metadata();
        const outputStats = await stat(destination);
        const expectedWidth = Math.min(width, sourceMetadata.width);
        const expectedHeight = Math.round(sourceMetadata.height * expectedWidth / sourceMetadata.width);
        if (metadata.width !== expectedWidth || Math.abs(metadata.height - expectedHeight) > 1) {
          throw new Error(`Unexpected ${format} dimensions for ${fixture.name} at ${width}px`);
        }
        if (fixture.alpha && !metadata.hasAlpha) throw new Error(`${format} output discarded transparency for ${fixture.name}`);
        const referencePixels = await pixels(sourcePath, expectedWidth);
        const outputPixels = await pixels(destination, expectedWidth);
        const quality = psnr(referencePixels, outputPixels);
        if (quality < 28) throw new Error(`Quality regression: ${fixture.name} ${format} ${width}px PSNR ${quality.toFixed(2)} dB`);
        if (fixture.photo && outputStats.size >= sourceStats.size) {
          throw new Error(`Responsive ${format} output is not smaller than ${fixture.name} source at ${width}px`);
        }
        if (width === fixture.widths[0] && format === "webp") {
          const previewPath = path.join(previewDir, `${path.parse(fixture.name).name}-webp.webp`);
          await copyFile(destination, previewPath);
          fixtureReport.preview = path.relative(process.cwd(), previewPath);
        }
        fixtureReport.variants.push({
          format, width: metadata.width, height: metadata.height, bytes: outputStats.size,
          psnrDb: Number(quality.toFixed(2)), smallerThanSource: outputStats.size < sourceStats.size,
          preservesAlpha: Boolean(metadata.hasAlpha)
        });
      }
    }
    report.fixtures.push(fixtureReport);
  }

  report.elapsedMs = Math.round(performance.now() - started);
  report.result = "passed";
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
  console.log(`Image fixture verification passed: ${report.fixtures.length} sources, ${report.fixtures.reduce((sum, item) => sum + item.variants.length, 0)} AVIF/WebP variants; ${report.elapsedMs} ms`);
} catch (error) {
  console.error(`Image fixture verification failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await rm(temporary, { recursive: true, force: true });
}
