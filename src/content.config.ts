import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { postSchema } from "./content/schemas";

const blog = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/blog" }),
  schema: postSchema,
});

export const collections = { blog };
