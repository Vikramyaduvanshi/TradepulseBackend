const cheerio = require("cheerio");
const { resolveGoogleNewsUrl } = require("./googleNewsResolver")
const { extractMainContent } = require("./scrape");

const BLOCKED = /captcha-delivery\.com|datadome|px-captcha|just a moment|checking your browser/i;
const HEADLINE_ONLY_DOMAINS = ["reuters.com", "bloomberg.com", "wsj.com", "ft.com"];
const UA = { "User-Agent": "Mozilla/5.0 (compatible; MarketNewsBot/1.0)" };
const DEBUG = process.env.NEWS_DEBUG === "1";
const log = (...a) => DEBUG && console.log(...a);

const STOP = new Set([
  "the", "and", "for", "with", "from", "that", "this", "says", "said", "after",
  "amid", "over", "into", "will", "have", "has", "are", "was", "its", "not",
  "new", "may", "could", "sources", "say", "news", "more", "than",
]);

function cleanHeadline(h) {
  return h
    .replace(/\s+-\s+[^-]+$/, "")
    .replace(/^(EXCLUSIVE|UPDATE \d+|BREAKING):\s*/i, "")
    .trim();
}

function tokens(s) {
  return cleanHeadline(s)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

// aTokens ke kitne words bTokens me poore shabd ke roop me mile (0 se 1)
function overlap(aTokens, bTokens) {
  if (!aTokens.length) return 0;
  const b = new Set(bTokens);
  return aTokens.filter((w) => b.has(w)).length / aTokens.length;
}

// RSS title: sirf halka prefilter (outlets alag shabd use karte hain)
function titleMatches(headline, rssTitle) {
  return overlap(tokens(headline), tokens(rssTitle)) >= 0.3;
}

// Article text: asli check
function isSameStory(headline, text) {
  const sample = text.slice(0, 2000).toLowerCase().split(/[^a-z0-9]+/);
  return overlap(tokens(headline), sample) >= 0.6;
}

function isBlockedHost(host) {
  return HEADLINE_ONLY_DOMAINS.some((d) => host.endsWith(d));
}

async function fetchText(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!res.ok) { log("  status:", res.status); return null; }
  const html = await res.text();
  if (BLOCKED.test(html)) { log("  blocked page"); return null; }
  const text = extractMainContent(html);
  return text && text.length > 400 ? text : null;
}

async function findSameStoryText(headline) {
  const q = encodeURIComponent(cleanHeadline(headline));
  const rssUrl = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;

  const res = await fetch(rssUrl, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) { log("RSS status:", res.status); return null; }

  const $ = cheerio.load(await res.text(), { xmlMode: true });
  const items = $("item").slice(0, 6).toArray();
  log("RSS items:", items.length);

  for (const el of items) {
    const rssTitle = $(el).find("title").text();
    log("TRY:", rssTitle);
    if (!titleMatches(headline, rssTitle)) { log("  skip: title match nahi"); continue; }

    const sourceUrl = $(el).find("source").attr("url") || "";
    const host = sourceUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
    if (isBlockedHost(host)) { log("  skip: blocked domain"); continue; }

    try {
      const realUrl = await resolveGoogleNewsUrl($(el).find("link").text());
      log("  resolved:", realUrl);
      if (!realUrl) continue;

      const text = await fetchText(realUrl);
      log("  text length:", text ? text.length : "none");
      if (text && isSameStory(headline, text)) {
        return { content: text, url: realUrl };
      }
      if (text) log("  not the same story");
    } catch (e) {
      log("  error:", e.message);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

async function getNewsContent(item) {
  // 1) Item ka apna link
  try {
    const realUrl = await resolveGoogleNewsUrl(item.url);
    if (!realUrl) throw new Error("unresolved");

    const host = new URL(realUrl).hostname.replace(/^www\./, "");
    if (isBlockedHost(host)) throw new Error("headline-only domain: " + host);

    const text = await fetchText(realUrl);
    if (text) return { mode: "full", content: text, url: realUrl };
  } catch (e) {
    log("FALLBACK REASON:", e.message);
  }

  // 2) Wahi khabar kisi aur site par
  try {
    const alt = await findSameStoryText(item.headline);
    if (alt) return { mode: "full", content: alt.content, url: alt.url };
    log("SAME-STORY: koi doosri site nahi mili");
  } catch (e) {
    log("SAME-STORY SEARCH ERROR:", e.message);
  }

  // 3) Headline-only
  return {
    mode: "headline",
    content: `HEADLINE ONLY (published ${item.publishedAt}): ${item.headline}`,
  };
}

module.exports = { getNewsContent };

// // Sirf seedha run karne par chalega (require par nahi)
// if (require.main === module) {
//   const item = {
//     headline: "Oil stocks in US strategic petroleum reserve fall to lowest level since 1982 - Reuters",
//     url: "https://news.google.com/rss/articles/CBMivwFBVV95cUxOemZ0VjlObG5vbzU4Q1pndEJWeXp2RkJWNTVNekJaRmRFNi1wY0N6WE5kUFVMeDFKOVFzTEpLdHN1Tl83VGdjSnlGZWE2TUg1MXVWaExHVnhUZE1nN0Y2NGdiYmd4LU8yV2V1MmJtZV8wV1hNZkZaRmEwTVhqT05yam1nWk1qN1RJOE9nZ0V3Z2tuUW1QWjhyck1scndTWkZTUnZVUTR2d3ZRWGpncmVIN0NwcTB1UUFVU2o0eHplNA?oc=5",
//     publishedAt: "2026-11-30T15:49:32.000Z",
//   };

//   getNewsContent(item).then((r) => {
//     console.log("MODE:", r.mode);
//     console.log("URL:", r.url || "-");
//     console.log("LENGTH:", r.content.length);
//     console.log("----- CONTENT -----");
//     console.log(r.content);
//   });
// }