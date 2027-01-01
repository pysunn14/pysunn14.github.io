export function paperJson(status, data) {
  return new Response(JSON.stringify(data), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function paperRequestJson(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new TypeError("본문이 비어 있습니다.");
  const decoder = new TextDecoder();
  let text = "", size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32_768) {
      await reader.cancel();
      throw Object.assign(new Error("논문 정보가 너무 깁니다."), { status: 413 });
    }
    text += decoder.decode(value, { stream: true });
  }
  const input = JSON.parse(text + decoder.decode());
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("올바른 논문 정보가 필요합니다.");
  return input;
}

// Shared with both routes so lookup and publishing have the same access rules.
export async function paperRequestAllowed(request, verify, local = false) {
  if (!local && !(await verify(request))) return paperJson(403, { error: "작성자 인증이 필요합니다." });
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return paperJson(403, { error: "요청 출처가 올바르지 않습니다." });
  if (!request.headers.get("Content-Type")?.startsWith("application/json"))
    return paperJson(415, { error: "JSON 요청만 받습니다." });
  return null;
}

export function paperError(error, fallback) {
  if (error instanceof TypeError || error instanceof SyntaxError) return paperJson(400, { error: error.message });
  if ([409, 413].includes(error?.status)) return paperJson(error.status, { error: error.message });
  // Metadata and remote services can be unavailable. Never expose auth values or response bodies.
  return paperJson(502, { error: fallback });
}
