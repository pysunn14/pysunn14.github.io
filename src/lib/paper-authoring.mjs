import { paperCategory, suggestCategory } from "./paper-categories.mjs";

// Papers are identified by a canonical arXiv ID or DOI, never by a title or
// a caller-supplied file path. Only the verified metadata endpoints are fetched.
const MAX_METADATA_BYTES = 512 * 1024;
const REPO_CONTENTS = "https://api.github.com/repos/pysunn14/pysunn14.github.io/contents";
const ARXIV_ID = /^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Za-z]{2})?\/\d{7})(?:v\d+)?$/i;
const DOI = /^10\.\d{4,9}\/[^\s]+$/i;

export function parsePaperSource(value) {
  if (typeof value !== "string" || value.length > 1000) throw new TypeError("논문 링크를 확인해 주세요.");
  const input = value.trim();
  let id = input.replace(/^arxiv:\s*/i, "");
  let doi = input.replace(/^doi:\s*/i, "");
  if (/^https?:\/\//i.test(input)) {
    let url;
    try { url = new URL(input); } catch { throw new TypeError("논문 링크가 올바르지 않습니다."); }
    if (url.username || url.password || url.port) throw new TypeError("논문 링크가 올바르지 않습니다.");
    if (["arxiv.org", "www.arxiv.org", "export.arxiv.org"].includes(url.hostname)) {
      try { id = decodeURIComponent(url.pathname).replace(/^\/(?:abs|pdf|html)\//, "").replace(/\.pdf$/i, ""); }
      catch { throw new TypeError("arXiv 링크가 올바르지 않습니다."); }
    } else if (["doi.org", "dx.doi.org"].includes(url.hostname)) {
      try { doi = decodeURIComponent(url.pathname.slice(1)); }
      catch { throw new TypeError("DOI 링크가 올바르지 않습니다."); }
    } else {
      throw new TypeError("arXiv 또는 DOI 링크만 자동 조회할 수 있습니다.");
    }
  }
  const arxivDoi = doi.match(/^10\.48550\/arxiv\.(.+)$/i);
  if (arxivDoi) id = arxivDoi[1];
  if (ARXIV_ID.test(id)) {
    const identifier = id.replace(/v\d+$/i, "").toLowerCase();
    return { kind: "arxiv", identifier, sourceUrl: `https://arxiv.org/abs/${identifier}` };
  }
  if (DOI.test(doi) && !/[\u0000-\u001f\u007f<>]/.test(doi)) {
    const identifier = doi.toLowerCase();
    return { kind: "doi", identifier, sourceUrl: "https://doi.org/" + identifier.split("/").map(encodeURIComponent).join("/") };
  }
  throw new TypeError("arXiv 또는 DOI 링크/식별자를 입력해 주세요.");
}

export async function paperKey(sourceUrl) {
  const src = parsePaperSource(sourceUrl);
  if (src.kind === "arxiv") return `arxiv-${src.identifier.replace("/", "--")}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(src.identifier));
  return "doi-" + Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
}

function field(value, name, maxLength, required = true) {
  if ((value == null || value === "") && !required) return "";
  if (typeof value !== "string") throw new TypeError(`${name} 항목이 올바르지 않습니다.`);
  const result = value.trim().replace(/\s+/g, " ");
  if ((required && !result) || result.length > maxLength || /[\u0000-\u001f\u007f]/.test(result))
    throw new TypeError(`${name} 항목을 확인해 주세요.`);
  return result;
}

function httpsUrl(value, name, required = true) {
  if (!required && (value == null || value === "")) return "";
  const input = field(value, name, 1500, required);
  let url;
  try { url = new URL(input); } catch { throw new TypeError(`${name} 링크를 확인해 주세요.`); }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    throw new TypeError(`${name}에는 HTTPS 링크를 사용해 주세요.`);
  return url.href;
}

function publicationDate(value) {
  if (!value) return "";
  if (typeof value !== "string" || !/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value))
    throw new TypeError("공개일은 YYYY, YYYY-MM 또는 YYYY-MM-DD로 입력해 주세요.");
  const full = value.length === 4 ? value + "-01-01" : value.length === 7 ? value + "-01" : value;
  const date = new Date(full + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== full)
    throw new TypeError("공개일을 확인해 주세요.");
  return value;
}

export async function createPaperSource(input, now = new Date()) {
  if (!input || typeof input !== "object") throw new TypeError("논문 정보가 필요합니다.");
  const { sourceUrl } = parsePaperSource(input.sourceUrl);
  const record = {
    sourceUrl,
    title: field(input.title, "제목", 600),
    authors: field(input.authors, "저자", 4000),
    topic: field(input.topic, "주제", 120),
    category: paperCategory(input.category ?? suggestCategory(input.topic, input.title)),
    venue: field(input.venue, "학회", 250, false),
    publishedAt: publicationDate(input.publishedAt),
    paperUrl: httpsUrl(input.paperUrl || sourceUrl, "논문"),
    codeUrl: httpsUrl(input.codeUrl, "코드", false),
    addedAt: now.toISOString(),
  };
  const key = await paperKey(sourceUrl);
  return { key, record, source: JSON.stringify(record, null, 2) + "\n" };
}

// The Atom response is a small, fixed-format data document. Extract supported
// element text only; never run XML entity expansion or fetch resource references.
function xmlText(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (token, entity) => {
      const named = {amp: "&", lt: "<", gt: ">", quot: '"', apos: "'"};
      if (entity in named) return named[entity];
      if (entity.startsWith("#")) {
        const cp = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        if (cp >= 0x20 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)) return String.fromCodePoint(cp);
      }
      return token;
    }).trim().replace(/\s+/g, " ");
}
function elements(xml, tag) {
  return [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\/${tag}\\s*>`, "gi"))].map(match => match[1]);
}
function element(xml, tag) { return xmlText(elements(xml, tag)[0] || ""); }

export function suggestTopic(title, summary = "") {
  const rules = [
    [/speculative decoding|draft model|speculation/i, "Speculative Decoding"],
    [/attention kernel|flashattention|flashinfer|attention engine/i, "Attention Kernels"],
    [/kv[ -]?cache|key.value cache/i, "KV Cache"],
    [/mixture.of.experts|\bMoE\b|expert parallel/i, "Mixture of Experts"],
    [/quantiz|low.bit|\bINT4\b|\bFP8\b/i, "Quantization"],
    [/reinforcement learning|policy optimization|preference optimization|\bRLHF\b|\bRLVR\b|\bGRPO\b|\bDPO\b|\bSPDO\b/i, "Reinforcement Learning"],
    [/distillation|on.policy|off.policy/i, "Distillation"],
    [/vision.language|multimodal|\bVLM\b/i, "Multimodal AI"],
    [/inference|serving|decoding|gpu kernel|throughput/i, "LLM Systems"],
  ];
  // Prefer the title over mentions of unrelated baselines in the abstract.
  for (const text of [title, summary]) {
    for (const [pattern, topic] of rules) if (pattern.test(text)) return topic;
  }
  return "Other";
}
function githubCandidate(text) {
  const match = text.match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+/i);
  if (!match) return "";
  const url = match[0].replace(/[.,;]+$/, "");
  return url.endsWith(".git") ? url.slice(0, -4) : url;
}

export function parseArxivMetadata(xml, expected) {
  if (/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml)) throw new Error("허용되지 않은 arXiv 응답입니다.");
  const entry = elements(xml, "entry")[0];
  if (!entry) throw new Error("arXiv에서 논문을 찾지 못했습니다.");
  const id = element(entry, "id");
  let canonical;
  try { canonical = parsePaperSource(id); } catch { throw new Error("arXiv에서 논문을 찾지 못했습니다."); }
  if (canonical.sourceUrl !== expected.sourceUrl) throw new Error("arXiv에서 일치하는 논문을 찾지 못했습니다.");
  const title = element(entry, "title");
  const authors = elements(entry, "author").map(author => element(author, "name")).filter(Boolean).join(", ");
  if (!title || !authors) throw new Error("arXiv 논문 정보가 불완전합니다.");
  const journal = element(entry, "arxiv:journal_ref");
  const comment = element(entry, "arxiv:comment");
  const accepted = comment.match(/(?:accepted (?:at|to|by|for)|to appear (?:at|in))\s+([^.;\n]{2,100})/i)?.[1]?.trim() || "";
  const summary = element(entry, "summary");
  const topic = suggestTopic(title, summary);
  return {
    sourceUrl: canonical.sourceUrl, title, authors, topic, category: suggestCategory(topic, title, summary),
    venue: journal || accepted,
    publishedAt: element(entry, "published").slice(0, 10),
    paperUrl: canonical.sourceUrl,
    codeUrl: githubCandidate(comment) || githubCandidate(summary),
    venueEvidence: journal ? "arXiv journal reference" : accepted ? "arXiv 저자 코멘트 (확인 필요)" : "",
  };
}

export function parseCrossrefMetadata(data, expected) {
  const m = data?.message;
  if (typeof m?.DOI !== "string" || m.DOI.toLowerCase() !== expected.identifier)
    throw new Error("Crossref에서 일치하는 DOI를 찾지 못했습니다.");
  const title = xmlText(typeof m.title?.[0] === "string" ? m.title[0].replace(/<[^>]*>/g, "") : "");
  const authors = (Array.isArray(m.author) ? m.author : []).map(a =>
    [a.given, a.family].filter(v => typeof v === "string").join(" ") || (typeof a.name === "string" ? a.name : "")
  ).filter(Boolean).join(", ");
  if (!title) throw new Error("Crossref 논문 정보가 불완전합니다.");
  const date = m.published?.["date-parts"]?.[0] || [];
  const publishedAt = date.slice(0, 3).map((n, i) => String(n).padStart(i === 0 ? 4 : 2, "0")).join("-");
  const venue = xmlText(typeof m["container-title"]?.[0] === "string" ? m["container-title"][0] : "");
  const summary = typeof m.abstract === "string" ? m.abstract.replace(/<[^>]*>/g, " ") : "";
  const topic = suggestTopic(title, summary);
  return {
    sourceUrl: expected.sourceUrl, title, authors, topic, category: suggestCategory(topic, title, summary),
    venue, publishedAt, paperUrl: expected.sourceUrl, codeUrl: githubCandidate(summary),
    venueEvidence: venue ? "Crossref 출판 메타데이터" : "",
  };
}

async function readMetadata(response) {
  if (!response.ok) throw new Error(`공식 API 조회 실패 (HTTP ${response.status})`);
  const reader = response.body?.getReader();
  if (!reader) throw new Error("공식 API 응답이 비었습니다.");
  let size = 0;
  let text = "";
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_METADATA_BYTES) {
      await reader.cancel();
      throw new Error("API 응답 크기 제한을 초과했습니다.");
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

export async function lookupPaper(value, fetcher = fetch) {
  const src = parsePaperSource(value);
  const url = src.kind === "arxiv"
    ? "https://export.arxiv.org/api/query?" + new URLSearchParams({ id_list: src.identifier, max_results: "1" })
    : "https://api.crossref.org/works/" + encodeURIComponent(src.identifier);
  const response = await fetcher(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
    headers: { Accept: src.kind === "arxiv" ? "application/atom+xml" : "application/json", "User-Agent": "pysunn-paper-library/1.0" },
  });
  const content = await readMetadata(response);
  return src.kind === "arxiv"
    ? parseArxivMetadata(content, src)
    : parseCrossrefMetadata(JSON.parse(content), src);
}

function base64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let start = 0; start < bytes.length; start += 8192)
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(binary);
}

export async function publishPaper(input, token, fetcher = fetch) {
  const { key, source } = await createPaperSource(input);
  if (!token) throw new Error("GitHub 저장 설정이 완료되지 않았습니다.");
  const path = `src/content/papers/${key}.json`;
  const response = await fetcher(`${REPO_CONTENTS}/${path}`, {
    method: "PUT", redirect: "manual",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "pysunn-blog-writer",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2026-03-10",
    },
    body: JSON.stringify({ message: "Add paper to reading list", branch: "main", content: base64Utf8(source) }),
  });
  if (response.status === 409 || response.status === 422)
    throw Object.assign(new Error("이미 등록된 논문이거나 저장소가 변경됐습니다."), { status: 409 });
  if (!response.ok) throw new Error(`GitHub 저장 실패 (HTTP ${response.status})`);
  return { key, path };
}
