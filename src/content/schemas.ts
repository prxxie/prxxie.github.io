import { z } from "zod";

/**
 * Shared content schemas (US-BLOG-001). Defined here and imported by
 * src/content.config.ts so unit tests exercise the same schema the build uses.
 * Field rules: docs/01-overview/architecture.md § Content contracts (Post).
 */

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const postSchema = z
  .object({
    title: z.string().min(1).max(120),
    description: z.string().min(1).max(200),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z
      .array(z.string().regex(KEBAB_CASE, "each tag must be kebab-case"))
      .refine((tags) => new Set(tags).size === tags.length, { message: "tags must be unique" })
      .default([]),
    draft: z.boolean().default(false),
  })
  .refine((post) => post.updatedDate === undefined || post.updatedDate >= post.pubDate, {
    message: "updatedDate must be on or after pubDate",
    path: ["updatedDate"],
  });

export type Post = z.infer<typeof postSchema>;
