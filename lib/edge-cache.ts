const PROFILE_PATH = /^\/id\/([^/]+)\/?$/;
export const PROFILE_CACHE_CONTROL = "public, max-age=0, s-maxage=60";

export function profileCacheKey(url: string | URL) {
  const { origin, pathname } = new URL(url);
  const match = PROFILE_PATH.exec(pathname);
  return match ? new Request(`${origin}/id/${match[1]}`) : null;
}

export async function purgeProfilePage(slug: string, requestUrl: string) {
  const edge = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const key = profileCacheKey(new URL(`/id/${encodeURIComponent(slug)}`, requestUrl));
  if (edge && key) await edge.delete(key);
}

const UNAVAILABLE_HTML = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Profile unavailable</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400..700&display=swap"><style>body{margin:0;min-height:100svh;display:grid;place-items:center;padding:clamp(16px,4vw,48px);box-sizing:border-box;background:#fbf7f2;color:#281e1c;font-family:"Host Grotesk",system-ui,sans-serif}main{width:min(600px,100%);box-sizing:border-box;display:grid;gap:20px;padding:clamp(24px,5vw,44px);background:#fffcf8;border:1px solid #dfcfc5;border-top:4px solid #e9ae57;border-radius:12px}h1,p{margin:0}h1{font-size:clamp(32px,5vw,48px);font-weight:660;line-height:1.12;letter-spacing:-.028em}p{color:#675752;font-size:17px;line-height:1.5}a{justify-self:start;color:#931d30;font-weight:600;text-underline-offset:.22em}a:focus-visible{outline:2px solid #aa2539;outline-offset:4px}</style></head><body><main><h1>Profile unavailable</h1><p>This profile is not available.</p><a href="/">Back to home</a></main></body></html>`;

function unavailableResponse() {
  return new Response(UNAVAILABLE_HTML, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": PROFILE_CACHE_CONTROL, "X-Robots-Tag": "noindex, nofollow" } });
}

type Handler = (request: Request, env: unknown, ctx: { waitUntil(promise: Promise<unknown>): void }) => Promise<Response>;

function isProfileDocumentRequest(request: Request) {
  if (request.method !== "GET") return false;
  if (!request.headers.get("accept")?.toLowerCase().includes("text/html")) return false;
  if (request.headers.has("rsc") || new URL(request.url).searchParams.has("_rsc")) return false;
  if (request.headers.has("next-router-prefetch")) return false;
  if (request.headers.has("next-router-segment-prefetch")) return false;
  return true;
}

export function withProfileEdgeCache(handler: Handler): Handler {
  return async (request, env, ctx) => {
    const key = isProfileDocumentRequest(request) ? profileCacheKey(request.url) : null;
    const edge = (globalThis as { caches?: { default?: Cache } }).caches?.default;
    if (!key || !edge) return handler(request, env, ctx);
    const hit = await edge.match(key);
    if (hit) return hit;
    const response = await handler(request, env, ctx);
    const isHtml200 = response.status === 200 && response.headers.get("content-type")?.startsWith("text/html");
    if (!isHtml200 && response.status !== 404) return response;
    let cacheable: Response;
    if (response.status === 404) { await response.body?.cancel(); cacheable = unavailableResponse(); }
    else { cacheable = new Response(response.body, response); cacheable.headers.set("Cache-Control", PROFILE_CACHE_CONTROL); }
    ctx.waitUntil(edge.put(key, cacheable.clone()));
    return cacheable;
  };
}
