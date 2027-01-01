import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePaperSource, paperKey, createPaperSource, parseArxivMetadata, parseCrossrefMetadata, lookupPaper, publishPaper, suggestTopic } from "./paper-authoring.mjs";
import { paperRequestAllowed, paperRequestJson, paperError } from "./paper-api.mjs";

const dflashSource = "https://arxiv.org/abs/2602.06036";
const source = parsePaperSource(dflashSource);
const draft = { sourceUrl: dflashSource, title: "DFlash", authors: "Jian Chen", topic: "Speculative Decoding", publishedAt: "2026-02-05" };
const atom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><title>Search Results</title>
<entry><id>http://arxiv.org/abs/2602.06036v2</id><title>DFlash: Block Diffusion &amp; &#70;lash Speculative Decoding</title>
<published>2026-02-05T18:59:30Z</published>
<summary>Attention and speculative decoding.</summary>
<author><name>Jian Chen</name></author><author><name>Yesheng Liang</name></author><author><name>Zhijian Liu</name></author>
<arxiv:comment>Accepted at ICML 2026. Camera-ready version. Code: https://github.com/z-lab/dflash</arxiv:comment>
</entry></feed>`;

test("canonicalizes arXiv variants, version links and arXiv DOI", async () => {
  for (const id of [
    dflashSource, "https://arxiv.org/pdf/2602.06036v2.pdf?download=1",
    "https://arxiv.org/html/2602.06036v1", "arXiv:2602.06036v3",
    "https://doi.org/10.48550/arXiv.2602.06036", "2602.06036",
  ]) {
    assert.deepEqual(parsePaperSource(id), source);
    assert.equal(await paperKey(id), "arxiv-2602.06036");
  }
  assert.equal(await paperKey("https://arxiv.org/abs/cs/9901001v2"), "arxiv-cs--9901001");
});

test("canonicalizes DOI and restricts identifier path construction", async () => {
  const a = await paperKey("https://doi.org/10.1145/3292500.3330701");
  assert.match(a, /^doi-[0-9a-f]{64}$/);
  assert.equal(a, await paperKey("doi:10.1145/3292500.3330701"));
  assert.equal((parsePaperSource("10.1000/ABC")).identifier, "10.1000/abc");
  for (const invalid of ["https://evil.com/abs/2602.06036", "http://arxiv.org.evil.com/abs/2602.06036", "http://user:pass@arxiv.org/abs/2602.06036", "http://arxiv.org:8080/abs/2602.06036", "file:///etc/passwd", "../foo", "javascript:alert(1)"]) {
    assert.throws(() => parsePaperSource(invalid), TypeError);
  }
});

test("parse actual arXiv Atom fields, author comments and source matching", () => {
  const p = parseArxivMetadata(atom, source);
  assert.equal(p.title, "DFlash: Block Diffusion & Flash Speculative Decoding");
  assert.equal(p.authors, "Jian Chen, Yesheng Liang, Zhijian Liu");
  assert.equal(p.topic, "Speculative Decoding");
  assert.equal(p.category, "ML Systems");
  assert.equal(p.venue, "ICML 2026");
  assert.match(p.venueEvidence, /확인 필요/);
  assert.equal(p.codeUrl, "https://github.com/z-lab/dflash");
  assert.equal(p.publishedAt, "2026-02-05");
  assert.throws(() => parseArxivMetadata(atom.replace("2602.06036v2", "2602.06037v2"), source), /일치/);
  assert.throws(() => parseArxivMetadata("<!DOCTYPE feed>"+atom, source), /허용되지/);
  const noComment = parseArxivMetadata(atom.replace(/<arxiv:comment>[\s\S]*?<\/arxiv:comment>/g, ""), source);
  assert.equal(noComment.venue, "");
  assert.equal(noComment.codeUrl, "");
});

test("parse Crossref DOI metadata and preserve partial dates", () => {
  const expected = parsePaperSource("10.1000/example");
  const p = parseCrossrefMetadata({message:{DOI:"10.1000/EXAMPLE",title:["A &amp; B"],author:[{given:"A",family:"B"}],"container-title":["Proceedings"],published:{"date-parts":[[2026,9]]}}}, expected);
  assert.equal(p.title, "A & B");
  assert.equal(p.authors, "A B");
  assert.equal(p.publishedAt, "2026-09");
  assert.equal(p.venue, "Proceedings");
  assert.throws(() => parseCrossrefMetadata({message:{DOI:"10.1000/different"}}, expected), /일치/);
});

test("topic prefers title; unknown paper stays Other", () => {
  assert.equal(suggestTopic("FlashInfer attention engine", "speculative decoding baseline"), "Attention Kernels");
  assert.equal(suggestTopic("A miscellaneous paper"), "Other");
});

test("metadata lookup uses only fixed official endpoints and rejects redirects", async () => {
  const p = await lookupPaper("https://arxiv.org/pdf/2602.06036v1", async (url, options) => {
    assert.equal(url, "https://export.arxiv.org/api/query?id_list=2602.06036&max_results=1");
    assert.equal(options.redirect, "manual");
    return new Response(atom);
  });
  assert.equal(p.sourceUrl, dflashSource);
  await lookupPaper("https://doi.org/10.1000/ABC", async (url, options) => {
    assert.equal(url, "https://api.crossref.org/works/10.1000%2Fabc");
    assert.equal(options.redirect, "manual");
    return Response.json({message:{DOI:"10.1000/abc",title:["Paper"]}});
  });
  await assert.rejects(lookupPaper("2602.06036", async () => new Response("", { status: 429 })), /429/);
  await assert.rejects(lookupPaper("2602.06036", async () => new Response("", { status: 302, headers: { Location: "https://evil.example" } })), /302/);
  await assert.rejects(lookupPaper("2602.06036", async () => new Response("x".repeat(550000))), /크기/);
  await assert.rejects(lookupPaper("http://127.0.0.1/a", async () => assert.fail("arbitrary URL reached fetch")), TypeError);
});

test("validates paper data and refuses unsafe links and impossible dates", async () => {
  const now = new Date("2027-01-01T00:00:00Z");
  const p = await createPaperSource({ ...draft, venue:"", codeUrl:"", secret:"do not persist" }, now);
  assert.equal(p.key, "arxiv-2602.06036");
  assert.equal(p.record.paperUrl, dflashSource);
  assert.equal(p.record.addedAt, now.toISOString());
  assert.equal(p.record.codeUrl, "");
  assert.equal(p.record.category, "ML Systems");
  assert.equal((await createPaperSource({...draft,category:"Other"})).record.category,"Other");
  assert.equal(p.record.secret, undefined);
  for (const invalid of [{paperUrl:"javascript:alert(1)"},{codeUrl:"https://user:password@github.com/a/b"},{publishedAt:"2026-02-30"},{topic:""},{title:""},{authors:""},{category:"wrong"}]) {
    await assert.rejects(createPaperSource({...draft,...invalid}), TypeError);
  }
  assert.equal((await createPaperSource({...draft,publishedAt:"2026"})).record.publishedAt,"2026");
});

test("publication creates only the canonical new paper file; never overwrites", async () => {
  const p = await publishPaper(draft, "fake-test-token", async (url, options) => {
    assert.equal(url, "https://api.github.com/repos/pysunn14/pysunn14.github.io/contents/src/content/papers/arxiv-2602.06036.json");
    assert.equal(options.method, "PUT");
    assert.equal(options.redirect, "manual");
    const payload = JSON.parse(options.body);
    assert.equal(payload.branch, "main");
    assert.equal(payload.sha, undefined);
    assert.equal(JSON.parse(Buffer.from(payload.content,"base64").toString()).title, "DFlash");
    return Response.json({}, { status:201 });
  });
  assert.equal(p.key, "arxiv-2602.06036");
  await assert.rejects(publishPaper(draft, "fake-test-token", async () => Response.json({}, {status:422})), {status:409});
});

test("both metadata and writing require owner auth and same-origin JSON", async () => {
  const req = (origin = "https://pysunn.me", type = "application/json") => new Request("https://pysunn.me/api/papers/write", {
    method:"POST", headers:{"Origin":origin,"Content-Type":type}, body:JSON.stringify(draft)
  });
  assert.equal((await paperRequestAllowed(req(), async()=>false)).status,403);
  assert.equal((await paperRequestAllowed(req("https://evil.com"), async()=>true)).status,403);
  assert.equal((await paperRequestAllowed(req("https://pysunn.me","text/plain"),async()=>true)).status,415);
  assert.equal(await paperRequestAllowed(req(),async()=>true),null);
  assert.deepEqual(await paperRequestJson(req()),draft);
  await assert.rejects(paperRequestJson(new Request("https://pysunn.me",{method:"POST",body:JSON.stringify({text:"x".repeat(33000)})})),{status:413});
});

test("paper API errors do not leak raw upstream response", async () => {
  const response = paperError(new Error("secret"), "Fallback");
  assert.equal(response.status,502);
  assert.deepEqual(await response.json(),{error:"Fallback"});
});
