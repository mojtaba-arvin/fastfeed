import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import createMiniCssClassName from "mini-css-class-name/postcss-modules";

const siteUrl = process.env.SITE_URL;
const useShortCssModuleNames = process.env.FASTFEED_CSS_MODULE_NAMES !== "readable";
const generateScopedName = process.env.NODE_ENV === "production" && useShortCssModuleNames
  ? createMiniCssClassName()
  : "[name]__[local]___[hash:base64:5]";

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
    inlineStylesheets: "never",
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
