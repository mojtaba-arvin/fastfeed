import purgecss from "@fullhuman/postcss-purgecss";

const production = process.env.NODE_ENV === "production";
const purgeEnabled = production && process.env.FASTFEED_PURGECSS_ENABLED !== "0";

export default {
  plugins: purgeEnabled
    ? [
        purgecss({
          content: [
            "./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx,json}",
            "./content/**/*.{astro,html,js,jsx,ts,tsx,md,mdx,json}"
          ],
          safelist: {
            standard: [],
            deep: [],
            greedy: [/data-astro-cid-/]
          }
        })
      ]
    : []
};
