module.exports = {
  ci: {
    collect: {
      staticDistDir: "./dist",
      url: ["http://localhost/", "http://localhost/articles/", "http://localhost/articles/static-first-publishing/"],
      numberOfRuns: 3,
      settings: {
        preset: "desktop",
        throttlingMethod: "simulate",
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"]
      }
    },
    assert: {
      assertions: {
        "categories:performance": ["warn", { minScore: 0.98, aggregationMethod: "median" }],
        "categories:accessibility": ["error", { minScore: 0.95 }],
        "categories:best-practices": ["error", { minScore: 0.95 }],
        "categories:seo": ["error", { minScore: 0.95 }],
        "errors-in-console": "error",
        "largest-contentful-paint": ["warn", { maxNumericValue: 1200, aggregationMethod: "median" }],
        "cumulative-layout-shift": ["warn", { maxNumericValue: 0.05, aggregationMethod: "median" }],
        "total-blocking-time": ["warn", { maxNumericValue: 100, aggregationMethod: "median" }],
        "first-contentful-paint": ["warn", { maxNumericValue: 1000, aggregationMethod: "median" }],
        "speed-index": ["warn", { maxNumericValue: 1500, aggregationMethod: "median" }],
        "total-byte-weight": ["warn", { maxNumericValue: 500000, aggregationMethod: "median" }]
      }
    },
    upload: {
      target: "filesystem",
      outputDir: "./.lighthouseci/desktop-reports"
    }
  }
};
