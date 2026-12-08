import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const output = path.resolve("src/content/articles/images/generated");
await mkdir(output, { recursive: true });

function artwork(width, height, transparent = false) {
  const sky = transparent ? "none" : "url(#sky)";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#234e70"/><stop offset="1" stop-color="#b6d6c5"/></linearGradient>
      <linearGradient id="land" x2="0" y2="1"><stop stop-color="#8cae75"/><stop offset="1" stop-color="#234b3d"/></linearGradient>
      <radialGradient id="sun"><stop stop-color="#fff1b8"/><stop offset="1" stop-color="#e6a95c"/></radialGradient>
    </defs>
    ${transparent ? "" : `<rect width="${width}" height="${height}" fill="${sky}"/>`}
    <circle cx="${width * 0.76}" cy="${height * 0.24}" r="${Math.min(width,height) * 0.105}" fill="url(#sun)" opacity=".96"/>
    <path d="M0 ${height*.68} Q${width*.2} ${height*.28} ${width*.42} ${height*.66} T${width} ${height*.54} V${height} H0Z" fill="#547d69" opacity=".92"/>
    <path d="M0 ${height*.82} Q${width*.28} ${height*.48} ${width*.52} ${height*.82} T${width} ${height*.72} V${height} H0Z" fill="url(#land)"/>
    <path d="M0 ${height*.94} Q${width*.3} ${height*.78} ${width*.62} ${height*.96} T${width} ${height*.88} V${height} H0Z" fill="#173c35" opacity=".85"/>
    <g fill="#f3d9a1" opacity=".5"><circle cx="${width*.12}" cy="${height*.18}" r="${Math.max(3,width*.006)}"/><circle cx="${width*.2}" cy="${height*.13}" r="${Math.max(2,width*.004)}"/></g>
  </svg>`;
}

const fixtures = [
  { name: "landscape.jpg", width: 1600, height: 900, format: "jpeg", quality: 90, transparent: false },
  { name: "thumbnail.jpg", width: 640, height: 360, format: "jpeg", quality: 88, transparent: false },
  { name: "portrait.jpg", width: 720, height: 1080, format: "jpeg", quality: 90, transparent: false },
  { name: "transparent.png", width: 640, height: 420, format: "png", transparent: true },
  { name: "high-resolution.jpg", width: 4000, height: 3000, format: "jpeg", quality: 90, transparent: false }
];

for (const fixture of fixtures) {
  const input = Buffer.from(artwork(fixture.width, fixture.height, fixture.transparent));
  const image = sharp(input);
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
console.log(`Generated ${fixtures.length} deterministic JPEG/PNG image fixtures in ${output}`);
