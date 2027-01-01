import assert from "node:assert/strict";
import { test } from "node:test";
import { paperCategory, suggestCategory, paperFilter, paperFilterHref, filterPapers } from "./paper-categories.mjs";

test("paper categories separate systems, RL/post-training and multimodal", () => {
  assert.equal(suggestCategory("Attention Kernels", "FlashInfer"), "ML Systems");
  assert.equal(suggestCategory("Speculative Decoding", "DFlash"), "ML Systems");
  assert.equal(suggestCategory("Reinforcement Learning", "SPDO"), "Post-Training");
  assert.equal(suggestCategory("Distillation", "On-policy Distillation"), "Post-Training");
  assert.equal(suggestCategory("Other", "SPDO: Policy Optimization"), "Post-Training");
  assert.equal(suggestCategory("Other", "A VLM for Visual Reasoning"), "Multimodal AI");
  assert.equal(suggestCategory("Other", "Unrelated Paper"), "Other");
  assert.equal(suggestCategory("Attention Kernels", "A Faster Attention Engine", "Compared with reinforcement learning workloads"), "ML Systems");
  assert.throws(() => paperCategory("unrecognized"), TypeError);
});

test("filter links are shareable and invalid values default to All", () => {
  assert.equal(paperFilterHref("Post-Training"), "/papers?category=post-training");
  assert.equal(paperFilter("?category=post-training"), "Post-Training");
  assert.equal(paperFilter("?category=ml-systems"), "ML Systems");
  assert.equal(paperFilter("?category=multimodal-ai"), "Multimodal AI");
  assert.equal(paperFilter("?category=invalid"), "All");
  assert.equal(paperFilter(""), "All");
});

test("filter preserves ordered records and supports empty categories", () => {
  const papers = [{category:"Post-Training",title:"SPDO"},{category:"ML Systems",title:"DFlash"},{category:"ML Systems",title:"FlashInfer"}];
  assert.deepEqual(filterPapers(papers, "Post-Training"), [papers[0]]);
  assert.deepEqual(filterPapers(papers, "ML Systems"), papers.slice(1));
  assert.deepEqual(filterPapers(papers, "Multimodal AI"), []);
  assert.deepEqual(filterPapers(papers, "All"), papers);
});
