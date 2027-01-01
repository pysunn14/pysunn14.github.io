import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { verifyOwner } from "@/lib/github-auth.mjs";
import { lookupPaper } from "@/lib/paper-authoring.mjs";
import { paperJson, paperRequestJson, paperRequestAllowed, paperError } from "@/lib/paper-api.mjs";

export const POST: APIRoute = async ({ request, url }) => {
  const local = import.meta.env.DEV && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const denied = await paperRequestAllowed(request, (r: Request) => verifyOwner(r, env), local);
  if (denied) return denied;
  try {
    const { sourceUrl } = await paperRequestJson(request);
    return paperJson(200, await lookupPaper(sourceUrl));
  } catch (error) {
    return paperError(error, "공식 논문 API에서 정보를 가져오지 못했습니다. 링크를 확인하거나 직접 입력해 주세요.");
  }
};
