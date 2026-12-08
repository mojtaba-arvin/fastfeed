import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const output = path.resolve("src/content/articles/images/generated");
await mkdir(output, { recursive: true });

function raster(width, height, transparent = false, seed = 1) {
  const pixels = Buffer.alloc(width * height * 4);
  const sunX = width * 0.76;
  const sunY = height * 0.24;
  const sunRadius = Math.min(width, height) * 0.105;

  for (let y = 0; y < height; y += 1) {
    const vertical = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x += 1) {
      const horizontal = x / Math.max(1, width - 1);
      const ridge = 0.58 + 0.07 * Math.sin(horizontal * 7 + seed);
      const foreground = 0.77 + 0.045 * Math.sin(horizontal * 11 + seed * 0.31);
      const distance = Math.hypot(x - sunX, y - sunY);
      const noiseSeed = Math.sin((x * 12.9898 + y * 78.233 + seed * 37.719) * 0.01) * 43758.5453;
      const noise = (noiseSeed - Math.floor(noiseSeed) - 0.5) * 4;
      let red;
      let green;
      let blue;
      let alpha = 255;

      if (distance < sunRadius) {
        const glow = 1 - distance / sunRadius;
        red = 226 + 25 * glow;
        green = 157 + 70 * glow;
        blue = 81 + 95 * glow;
        alpha = transparent ? 240 : 255;
      } else if (vertical > foreground) {
        red = 24;
        green = 60;
        blue = 45;
      } else if (vertical > ridge) {
        red = 70;
        green = 112;
        blue = 83;
      } else {
        red = 34 + vertical * 55;
        green = 78 + vertical * 78;
        blue = 125 - vertical * 48;
      }

      if (transparent && vertical < ridge && distance >= sunRadius) alpha = 0;
      const offset = (y * width + x) * 4;
      pixels[offset] = Math.max(0, Math.min(255, Math.round(red + noise)));
      pixels[offset + 1] = Math.max(0, Math.min(255, Math.round(green + noise)));
      pixels[offset + 2] = Math.max(0, Math.min(255, Math.round(blue + noise)));
      pixels[offset + 3] = alpha;
    }
  }
  return pixels;
}

const fixtures = [
  { name: "landscape.jpg", width: 1600, height: 900, format: "jpeg", quality: 90, transparent: false, seed: 1 },
  { name: "thumbnail.jpg", width: 640, height: 360, format: "jpeg", quality: 88, transparent: false, seed: 2 },
  { name: "portrait.jpg", width: 720, height: 1080, format: "jpeg", quality: 90, transparent: false, seed: 3 },
  { name: "transparent.png", width: 640, height: 420, format: "png", transparent: true, seed: 4 },
  { name: "high-resolution.jpg", width: 4000, height: 3000, format: "jpeg", quality: 90, transparent: false, seed: 5 }
];

for (const fixture of fixtures) {
  const input = raster(fixture.width, fixture.height, fixture.transparent, fixture.seed);
  const image = sharp(input, { raw: { width: fixture.width, height: fixture.height, channels: 4 } });
  const destination = path.join(output, fixture.name);
  if (fixture.format === "png") {
    await image.png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(destination);
  } else {
    await image.jpeg({ quality: fixture.quality, mozjpeg: true, chromaSubsampling: "4:2:0" }).toFile(destination);
  }
  const metadata = await sharp(destination).metadata();
  if (metadata.width !== fixture.width || metadata.height !== fixture.height) {
    throw new Error(`Fixture dimensions changed for ${fixture.name}`);
  }
}
console.log(`Generated ${fixtures.length} deterministic raster JPEG/PNG fixtures in ${output}`);
