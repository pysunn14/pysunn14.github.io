import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { verifyOwner } from "@/lib/github-auth.mjs";
import { publishPaper } from "@/lib/paper-authoring.mjs";
import { paperJson, paperRequestJson, paperRequestAllowed, paperError } from "@/lib/paper-api.mjs";

export const POST: APIRoute = async ({ request }) => {
  const denied = await paperRequestAllowed(request, (r: Request) => verifyOwner(r, env));
  if (denied) return denied;
  const bindings = env as unknown as Record<string, string | undefined>;
  if (!bindings.BLOG_GITHUB_TOKEN) return paperJson(503, { error: "GitHub 저장 설정이 완료되지 않았습니다." });
  try {
    const input = await paperRequestJson(request);
    return paperJson(201, await publishPaper(input, bindings.BLOG_GITHUB_TOKEN));
  } catch (error) {
    return paperError(error, "논문을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
};
