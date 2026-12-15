export interface ParsedRssEntry {
  guid: string;
  title: string;
  link: string;
  description: string;
  pubDate: string | null;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match?.[1] ? decodeXmlEntities(match[1]) : "";
}

function extractAtomLink(block: string): string {
  const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch?.[1]) return hrefMatch[1].trim();
  return extractTag(block, "link");
}

/**
 * Zero-dependency lightweight RSS 2.0 & Atom XML parser for edge/serverless environments.
 */
export function parseRssXml(xml: string): ParsedRssEntry[] {
  const entries: ParsedRssEntry[] = [];
  const itemMatches = xml.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)>/gi) ?? [];

  for (const block of itemMatches) {
    const title = extractTag(block, "title");
    if (!title) continue;

    const link = extractAtomLink(block);
    const guid = extractTag(block, "guid") || extractTag(block, "id") || link || title;
    const description =
      extractTag(block, "description") ||
      extractTag(block, "summary") ||
      extractTag(block, "content");
    const pubDate =
      extractTag(block, "pubDate") ||
      extractTag(block, "updated") ||
      extractTag(block, "published") ||
      null;

    entries.push({ guid, title, link, description, pubDate });
  }

  return entries;
}
