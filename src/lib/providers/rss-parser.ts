import { unwrapRedirectUrl } from "../extractor/og-image";

export interface ParsedRssEntry {
  guid: string;
  title: string;
  link: string;
  description: string;
  pubDate: string | null;
  imageUrl: string | null;
  merchantUrl: string | null;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function stripHtml(input: string): string {
  return decodeXmlEntities(input)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractRawTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match?.[1] ? decodeXmlEntities(match[1]).trim() : "";
}

function extractAtomLink(block: string): string {
  const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch?.[1]) return decodeXmlEntities(hrefMatch[1]).trim();
  return stripHtml(extractRawTag(block, "link"));
}

function extractImageUrl(block: string, rawDescription: string): string | null {
  const mediaThumb = block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
  if (mediaThumb?.[1]?.startsWith("http")) return decodeXmlEntities(mediaThumb[1]);

  const mediaContent = block.match(
    /<media:content[^>]+url=["']([^"']+)["'][^>]*(?:medium=["']image["']|type=["']image\/)/i
  );
  if (mediaContent?.[1]?.startsWith("http")) return decodeXmlEntities(mediaContent[1]);

  const enclosure = block.match(
    /<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\//i
  );
  if (enclosure?.[1]?.startsWith("http")) return decodeXmlEntities(enclosure[1]);

  const imgTag = rawDescription.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgTag?.[1]?.startsWith("http")) return decodeXmlEntities(imgTag[1]);

  return null;
}

function extractMerchantUrl(rawDescription: string, fallbackLink: string): string | null {
  const hrefMatches = rawDescription.matchAll(/<a[^>]+href=["'](https?:\/\/[^"']+)["']/gi);
  for (const m of hrefMatches) {
    const candidate = unwrapRedirectUrl(decodeXmlEntities(m[1]));
    if (
      candidate &&
      !/dealnews\.com|redflagdeals\.com|slickdeals\.net|smartcanucks\.ca/i.test(candidate)
    ) {
      return candidate;
    }
  }

  const unwrapped = unwrapRedirectUrl(fallbackLink);
  if (
    unwrapped &&
    !/dealnews\.com|redflagdeals\.com|slickdeals\.net|smartcanucks\.ca/i.test(unwrapped)
  ) {
    return unwrapped;
  }

  return null;
}

/**
 * Zero-dependency lightweight RSS 2.0 & Atom XML parser with media thumbnail & merchant URL extraction.
 */
export function parseRssXml(xml: string): ParsedRssEntry[] {
  const entries: ParsedRssEntry[] = [];
  const itemMatches = xml.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)>/gi) ?? [];

  for (const block of itemMatches) {
    const title = stripHtml(extractRawTag(block, "title"));
    if (!title) continue;

    const link = extractAtomLink(block);
    const guid = stripHtml(extractRawTag(block, "guid") || extractRawTag(block, "id")) || link || title;
    const rawDesc =
      extractRawTag(block, "description") ||
      extractRawTag(block, "summary") ||
      extractRawTag(block, "content");
    const description = stripHtml(rawDesc);
    const pubDate =
      stripHtml(
        extractRawTag(block, "pubDate") ||
          extractRawTag(block, "updated") ||
          extractRawTag(block, "published")
      ) || null;

    const imageUrl = extractImageUrl(block, rawDesc);
    const merchantUrl = extractMerchantUrl(rawDesc, link);

    entries.push({ guid, title, link, description, pubDate, imageUrl, merchantUrl });
  }

  return entries;
}
