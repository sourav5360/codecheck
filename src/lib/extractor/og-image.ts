const MAX_HTML_BYTES = 100 * 1024; // 100 KB max read
const TIMEOUT_MS = 2500; // 2.5 second strict timeout

function extractOgImageFromHtml(html: string, baseUrl: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
  ];

  for (const regex of patterns) {
    const match = html.match(regex);
    const raw = match?.[1]?.trim();
    if (!raw) continue;
    try {
      const resolved = new URL(raw, baseUrl).toString();
      if (resolved.startsWith("http://") || resolved.startsWith("https://")) {
        return resolved;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return null;
}

/**
 * Zero-cost Open Graph fallback during sync:
 * - Server-side GET with 2.5s timeout and max 100 KB streamed HTML read.
 * - Fails silently if blocked (HTTP 403/429) or timed out.
 */
export async function fetchOgImage(productUrl: string): Promise<string | null> {
  if (!productUrl || !productUrl.startsWith("http")) return null;

  try {
    const res = await fetch(productUrl, {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "CodeCheckBot/1.0 (+https://codecheck-pwa.netlify.app)",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });

    if (!res.ok || res.status === 403 || res.status === 429) {
      return null;
    }

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return null;
    }

    const reader = res.body?.getReader();
    if (!reader) return null;

    const decoder = new TextDecoder("utf-8", { fatal: false });
    let html = "";
    let bytesRead = 0;

    while (bytesRead < MAX_HTML_BYTES) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      bytesRead += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (html.includes("</head>")) break;
    }

    try {
      await reader.cancel();
    } catch {
      // ignore cancel error
    }

    return extractOgImageFromHtml(html, res.url || productUrl);
  } catch {
    return null;
  }
}

/**
 * Unwraps common affiliate/aggregator redirect links (?url=, ?u=, ?redirect=, ?dest=)
 * to recover the direct merchant product URL where possible.
 */
export function unwrapRedirectUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    for (const key of ["url", "u", "redirect", "dest", "target", "goto", "link"]) {
      const inner = parsed.searchParams.get(key);
      if (inner && /^https?:\/\//i.test(inner)) {
        return inner;
      }
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
