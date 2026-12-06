const path = require("node:path");

module.exports = {
  ci: {
    collect: {
      staticDistDir: path.resolve(process.env.FASTFEED_LHCI_DIST || "./dist"),
      url: [
        "http://localhost/",
        "http://localhost/articles/",
        "http://localhost/articles/static-first-publishing/",
        "http://localhost/articles/benchmark-long-form/",
        "http://localhost/articles/benchmark-rtl-accessibility/"
      ],
      numberOfRuns: 1,
      settings: {
        throttlingMethod: "simulate",
        chromeFlags: "--no-sandbox --disable-dev-shm-usage",
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"]
      }
    },
    assert: {
      assertions: {
        "categories:performance": ["warn", { minScore: 0.90 }],
        "categories:accessibility": ["error", { minScore: 0.95 }],
        "categories:best-practices": ["error", { minScore: 0.95 }],
        "categories:seo": ["error", { minScore: 0.95 }],
        "errors-in-console": "error"
      }
    },
    upload: {
      target: "filesystem",
      outputDir: path.resolve(process.env.FASTFEED_LHCI_REPORTS || "./.lighthouseci/html-pipeline")
    }
  }
};
