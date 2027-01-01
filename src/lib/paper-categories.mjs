export const PAPER_CATEGORIES = /** @type {const} */ (["ML Systems", "Post-Training", "Multimodal AI", "Other"]);
export const PAPER_FILTERS = /** @type {const} */ (["All", ...PAPER_CATEGORIES]);
const FILTER_SLUGS = Object.freeze({
  "All": "", "ML Systems": "ml-systems", "Post-Training": "post-training", "Multimodal AI": "multimodal-ai", "Other": "other",
});

export function paperCategory(value = "Other") {
  const category = PAPER_CATEGORIES.find(item => item === value);
  if (!category) throw new TypeError("지원하는 논문 카테고리를 선택해 주세요.");
  return category;
}

export function suggestCategory(topic, title = "", summary = "") {
  const patterns = [
    [/post.training|reinforcement learning|policy optimization|preference optimization|\bRLHF\b|\bRLVR\b|\bGRPO\b|\bDPO\b|\bSPDO\b|distillation|reward model|on.policy|off.policy/i, "Post-Training"],
    [/vision.language|multimodal|\bVLM\b|image generation|video generation|vision transformer|\bOCR\b/i, "Multimodal AI"],
    [/speculative decoding|attention kernels?|flashattention|flashinfer|\bkv[ -]?cache\b|quantiz|mixture.of.experts|\bMoE\b|gpu|inference|serving|llm systems|compiler|throughput/i, "ML Systems"],
  ];
  // Explicit technical topic and title trump incidental mentions in the abstract.
  for (const text of [topic, title, summary]) {
    for (const [pattern, category] of patterns) if (pattern.test(text)) return paperCategory(category);
  }
  return "Other";
}

export function paperFilter(search) {
  const slug = new URLSearchParams(search).get("category") || "";
  return PAPER_FILTERS.find(item => FILTER_SLUGS[item] === slug) || "All";
}

export function paperFilterHref(category) {
  return category === "All" ? "/papers" : `/papers?category=${FILTER_SLUGS[paperCategory(category)]}`;
}

export function filterPapers(papers, category) {
  return category === "All" ? papers : papers.filter(paper => paper.category === category);
}
