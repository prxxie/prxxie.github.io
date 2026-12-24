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

/** https:// only, any host (ADR-0002): projects are deployed elsewhere, the site stores only their URLs. */
const httpsUrl = z
  .url()
  .refine((url) => url.startsWith("https://"), { message: "URL must use https://" });

export const projectSchema = z.object({
  name: z.string().min(1).max(60),
  description: z
    .string()
    .min(1)
    .max(160)
    .refine((text) => !text.includes("\n"), { message: "description must be one line" }),
  stack: z.array(z.string().min(1)).min(1),
  liveUrl: httpsUrl,
  /** Omitted when the code is not public (US-PROJ-003). */
  repoUrl: httpsUrl.optional(),
  featured: z.boolean().default(false),
});

export type Project = z.infer<typeof projectSchema>;
