import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import createMiniCssClassName from "mini-css-class-name/postcss-modules";

const siteUrl = process.env.SITE_URL;
const benchmarkBuild = process.env.FASTFEED_BENCHMARK_INCLUDE_DRAFTS === "1";
const useShortCssModuleNames = process.env.FASTFEED_CSS_MODULE_NAMES !== "readable";
const inlineStylesheets = process.env.FASTFEED_INLINE_STYLESHEETS ?? "never";
if (!["auto", "never"].includes(inlineStylesheets)) {
  throw new Error("FASTFEED_INLINE_STYLESHEETS must be either auto or never");
}
const generateScopedName = process.env.NODE_ENV === "production" && useShortCssModuleNames
  ? createMiniCssClassName()
  : "[name]__[local]___[hash:base64:5]";

export default defineConfig({
  ...(siteUrl ? { site: siteUrl } : {}),
  integrations: siteUrl && !benchmarkBuild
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
  image: {
    // Only repository-controlled SVG sources are used; never process user-uploaded SVGs.
    dangerouslyProcessSVG: true
  },
  vite: {
    css: {
      modules: {
        generateScopedName
      }
    }
  },
  compressHTML: true,
  build: {
    format: "directory",
    inlineStylesheets,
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
