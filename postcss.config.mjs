import purgecss from "@fullhuman/postcss-purgecss";

const production = process.env.NODE_ENV === "production";

export default {
  plugins: production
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
