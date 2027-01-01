import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";
import { BLOG_CATEGORIES, DEFAULT_BLOG_CATEGORY } from "./lib/blog-categories.mjs";
import { PAPER_CATEGORIES } from "./lib/paper-categories.mjs";

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    publishedAt: z.string(),
    updatedAt: z.string().optional(),
    author: z.string().optional(),
    summary: z.string(),
    category: z.enum(BLOG_CATEGORIES).default(DEFAULT_BLOG_CATEGORY),
    image: z.string().optional(),
  }),
});

const papers = defineCollection({
  loader: glob({ pattern: "**/*.json", base: "./src/content/papers" }),
  schema: z.object({
    sourceUrl: z.url(),
    title: z.string(),
    authors: z.string(),
    topic: z.string(),
    category: z.enum(PAPER_CATEGORIES).default("Other"),
    venue: z.string().default(""),
    publishedAt: z.string().default(""),
    paperUrl: z.url(),
    codeUrl: z.string().default(""),
    addedAt: z.string().optional(),
  }),
});

export const collections = { blog, papers };
