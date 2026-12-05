module.exports = {
  ci: {
    collect: {
      staticDistDir: "./dist",
      url: ["http://localhost/", "http://localhost/articles/", "http://localhost/articles/static-first-publishing/"],
      numberOfRuns: 3,
      settings: {
        throttlingMethod: "simulate",
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"]
      }
    },
    assert: {
      assertions: {
        "categories:performance": ["warn", { minScore: 0.95, aggregationMethod: "median" }],
        "categories:accessibility": ["error", { minScore: 0.95 }],
        "categories:best-practices": ["error", { minScore: 0.95 }],
        "categories:seo": ["error", { minScore: 0.95 }],
        "errors-in-console": "error",
        "largest-contentful-paint": ["warn", { maxNumericValue: 1800, aggregationMethod: "median" }],
        "cumulative-layout-shift": ["warn", { maxNumericValue: 0.05, aggregationMethod: "median" }],
        "total-blocking-time": ["warn", { maxNumericValue: 100, aggregationMethod: "median" }],
        "first-contentful-paint": ["warn", { maxNumericValue: 1500, aggregationMethod: "median" }],
        "speed-index": ["warn", { maxNumericValue: 2000, aggregationMethod: "median" }],
        "total-byte-weight": ["warn", { maxNumericValue: 500000, aggregationMethod: "median" }]
      }
    },
    upload: {
      target: "filesystem",
      outputDir: "./.lighthouseci/reports"
    }
  }
};
