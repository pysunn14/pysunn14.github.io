import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { savePost } from "./local-blog-writer.mjs";

const post = {
  title: "첫 번째 글",
  slug: "첫-번째-글",
  publishedAt: "2026-09-29",
  summary: '따옴표 "포함" 요약',
  body: "## 본문\n\n내용입니다.",
};

test("saves a Markdown post with valid frontmatter", async () => {
  const directory = await mkdtemp(join(tmpdir(), "blog-writer-"));
  try {
    const result = await savePost(directory, { ...post, category: "Algorithm" });
    assert.equal(result.slug, post.slug);
    const source = await readFile(join(directory, "첫-번째-글.md"), "utf8");
    assert.match(source, /title: "첫 번째 글"/);
    assert.match(source, /category: "Algorithm"/);
    assert.match(source, /summary: "따옴표 \\"포함\\" 요약"/);
    assert.match(source, /## 본문\n\n내용입니다\./);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("does not overwrite a post with the same slug", async () => {
  const directory = await mkdtemp(join(tmpdir(), "blog-writer-"));
  try {
    await savePost(directory, post);
    await assert.rejects(savePost(directory, post), { code: "EEXIST" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects paths and impossible dates", async () => {
  const directory = await mkdtemp(join(tmpdir(), "blog-writer-"));
  try {
    await assert.rejects(savePost(directory, { ...post, slug: "../other" }), /slug/);
    await assert.rejects(savePost(directory, { ...post, publishedAt: "2026-02-30" }), /publishedAt/);
    await assert.rejects(savePost(directory, { ...post, category: "Unknown" }), /category/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("saves paper alongside blog with canonical identity and no overwrite", async () => {
  const { savePaper } = await import("./local-blog-writer.mjs");
  const directory = await mkdtemp(join(tmpdir(), "paper-writer-"));
  try {
    const draft = { sourceUrl: "https://arxiv.org/pdf/2602.06036v2", title: "DFlash", authors: "Jian Chen", topic: "Speculative Decoding" };
    const result = await savePaper(directory, draft);
    assert.equal(result.key, "arxiv-2602.06036");
    const saved = JSON.parse(await readFile(join(directory, "arxiv-2602.06036.json"), "utf8"));
    assert.equal(saved.sourceUrl, "https://arxiv.org/abs/2602.06036");
    await assert.rejects(savePaper(directory, {...draft, sourceUrl: "https://arxiv.org/abs/2602.06036v3"}), {code:"EEXIST"});
  } finally { await rm(directory, {recursive:true,force:true}); }
});
