import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

const siteUrl = process.env.SITE_URL;

export default defineConfig({
  ...(siteUrl ? { site: siteUrl } : {}),
  integrations: siteUrl
    ? [
        sitemap({
          namespaces: {
            news: false,
            xhtml: false,
            image: false,
            video: false
          }
        })
      ]
    : [],
  output: "static",
  compressHTML: true,
  build: {
    format: "directory",
    inlineStylesheets: "auto",
    sourcemap: false,
    minify: "terser",
    cssMinify: "lightningcss",
    terserOptions: {
      compress: {
        passes: 3,
        drop_console: true,
        drop_debugger: true
      },
      mangle: true,
      format: {
        comments: false
      }
    }
  }
});
