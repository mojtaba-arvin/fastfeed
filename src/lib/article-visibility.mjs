export function shouldIncludeArticle(data, env = process.env) {
  return !data.draft || env.FASTFEED_BENCHMARK_INCLUDE_DRAFTS === "1";
}
