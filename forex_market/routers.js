
const cheerio = require("cheerio");
const { resolveGoogleNewsUrl } = require("./googlenewsresolver");
const { extractMainContent } = require("./scrape");

const BLOCKED = /captcha-delivery\.com|datadome|px-captcha|just a moment|checking your browser/i;
const HEADLINE_ONLY_DOMAINS = ["reuters.com", "bloomberg.com", "wsj.com", "ft.com"];
const UA = { "User-Agent": "Mozilla/5.0 (compatible; MarketNewsBot/1.0)" };
function cleanHeadline(h) {
  return h
    .replace(/\s+-\s+[^-]+$/, "")          // end ka " - Reuters" hatao
    .replace(/^(EXCLUSIVE|UPDATE \d+|BREAKING):\s*/i, "")
    .trim();
}

function isSameStory(headline, text) {
  const words = cleanHeadline(headline)
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3);
  const sample = text.slice(0, 1500).toLowerCase();
  const hits = words.filter((w) => sample.includes(w)).length;
  return words.length > 0 && hits / words.length >= 0.6;
}

async function findSameStoryText(headline) {
  const q = encodeURIComponent(`"${cleanHeadline(headline)}"`);
  const rssUrl = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;

  const res = await fetch(rssUrl, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) return null;

  const $ = cheerio.load(await res.text(), { xmlMode: true });
  const items = $("item").slice(0, 6).toArray();

  for (const el of items) {
    // RSS me <source url="..."> se publisher ka domain resolve kiye bina mil jata hai
    const sourceUrl = $(el).find("source").attr("url") || "";
    const host = sourceUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
    if (HEADLINE_ONLY_DOMAINS.some((d) => host.endsWith(d))) continue;

    try {
      const realUrl = await resolveGoogleNewsUrl($(el).find("link").text());
      if (!realUrl) continue;

      const page = await fetch(realUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketNewsBot/1.0)" },
        signal: AbortSignal.timeout(15000),
      });
      if (!page.ok) continue;

      const html = await page.text();
      if (BLOCKED.test(html)) continue;

      const text = extractMainContent(html);
      if (text && text.length > 400 && isSameStory(headline, text)) {
        return { content: text, url: realUrl };
      }
    } catch {
      // agla link try karo
    }
    await new Promise((r) => setTimeout(r, 1000)); // Google ko ek saath hit mat karo
  }
  return null;
}

module.exports=findSameStoryText