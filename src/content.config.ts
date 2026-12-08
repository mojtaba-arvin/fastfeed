import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const articles = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/articles" }),
  schema: ({ image }) => z.object({
    title: z.string().min(1).max(120),
    description: z.string().min(1).max(200),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string().min(1).max(80),
    tags: z.array(z.string().min(1).max(32)).default([]),
    coverImage: image().optional(),
    coverImageAlt: z.string().min(1).max(160).optional(),
    draft: z.boolean().default(false)
  }).refine((article) => !article.coverImage || Boolean(article.coverImageAlt), {
    message: "Articles with a coverImage must provide meaningful coverImageAlt text",
    path: ["coverImageAlt"]
  })
});

export const collections = { articles };
